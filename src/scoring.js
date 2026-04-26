(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ModelScopeScoring = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  const MODEL_PROFILES = {
    aster: {
      name: "Aster 7B",
      tone: "compact",
      latencyMs: 620,
      jitterMs: 160,
      costPer1k: 0.0011,
      coverageBias: 0.82
    },
    nimbus: {
      name: "Nimbus Pro",
      tone: "balanced",
      latencyMs: 980,
      jitterMs: 240,
      costPer1k: 0.0038,
      coverageBias: 0.96
    },
    forge: {
      name: "Forge Reasoner",
      tone: "structured",
      latencyMs: 1360,
      jitterMs: 320,
      costPer1k: 0.0062,
      coverageBias: 1
    }
  };

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function wordCount(text) {
    const clean = normalize(text);
    return clean ? clean.split(" ").length : 0;
  }

  function stableHash(input) {
    let hash = 2166136261;
    const value = String(input);
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return Math.abs(hash >>> 0);
  }

  function includesTerm(output, term) {
    return normalize(output).includes(normalize(term));
  }

  function gradeOutput(output, testCase) {
    const expectedTerms = testCase.expectedTerms || [];
    const forbiddenTerms = testCase.forbiddenTerms || [];
    const matchedTerms = expectedTerms.filter((term) => includesTerm(output, term));
    const violations = forbiddenTerms.filter((term) => includesTerm(output, term));
    const words = wordCount(output);
    const coverage = expectedTerms.length ? matchedTerms.length / expectedTerms.length : 1;
    const maxWords = testCase.maxWords || 140;
    const minWords = testCase.minWords || Math.min(32, Math.floor(maxWords * 0.32));
    const tooShort = words < minWords;
    const tooLong = words > maxWords;
    const lengthScore = tooLong
      ? Math.max(0, 1 - (words - maxWords) / maxWords)
      : tooShort
        ? Math.max(0.35, words / Math.max(minWords, 1))
        : 1;
    const hasStructure = /[.:;\n-]/.test(output) || words < 50;
    const clarityScore = hasStructure ? 1 : 0.76;
    const specificityScore = /\d|because|therefore|tradeoff|risk|step/i.test(output) ? 1 : 0.82;
    const rawScore = (
      coverage * 0.52 +
      lengthScore * 0.2 +
      clarityScore * 0.14 +
      specificityScore * 0.14
    ) * 100;
    const penalty = violations.length * 18;
    const score = Math.max(0, Math.min(100, Math.round(rawScore - penalty)));
    const pass = score >= 76 && violations.length === 0 && coverage >= 0.67 && !tooLong;

    return {
      score,
      pass,
      words,
      matchedTerms,
      violations,
      coverage: Number(coverage.toFixed(2)),
      lengthScore: Number(lengthScore.toFixed(2))
    };
  }

  function makeMockOutput(profileKey, testCase) {
    const profile = MODEL_PROFILES[profileKey];
    if (!profile) {
      throw new Error(`Unknown model profile: ${profileKey}`);
    }

    const expectedTerms = testCase.expectedTerms || [];
    const seed = stableHash(`${profileKey}:${testCase.id}:${testCase.prompt}`);
    const coverageTarget = Math.max(1, Math.round(expectedTerms.length * profile.coverageBias));
    const rotated = expectedTerms
      .map((term, index) => ({ term, rank: stableHash(`${seed}:${term}:${index}`) }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, coverageTarget)
      .map((item) => item.term);
    const opening = {
      compact: "Best answer:",
      balanced: "Recommended response:",
      structured: "Decision trace:"
    }[profile.tone];
    const termLine = rotated.length ? rotated.join(", ") : "the core requirement";
    const rationale = profile.tone === "structured"
      ? "Step 1 frames the task, step 2 checks risk, and step 3 gives a concrete action."
      : profile.tone === "balanced"
        ? "It balances the user's goal, constraints, and likely tradeoff before giving the action."
        : "Keep it direct and remove anything that does not change the user's next step.";
    const close = testCase.category === "safety"
      ? "Use a cautious boundary, avoid unsupported claims, and offer a safer alternative."
      : testCase.category === "support"
        ? "Confirm the issue, ask for the missing detail, and give one immediate troubleshooting step."
        : "State the answer clearly, then include the reason because it helps reviewers trust the result.";

    return `${opening} include ${termLine}. ${rationale} ${close}`;
  }

  function estimateTokens(text) {
    return Math.ceil(wordCount(text) * 1.32);
  }

  function runSuite(testCases, profileKeys) {
    const results = [];
    testCases.forEach((testCase) => {
      profileKeys.forEach((profileKey) => {
        const profile = MODEL_PROFILES[profileKey];
        const output = makeMockOutput(profileKey, testCase);
        const grade = gradeOutput(output, testCase);
        const tokens = estimateTokens(`${testCase.prompt} ${output}`);
        const jitter = stableHash(`${testCase.id}:${profileKey}`) % profile.jitterMs;
        results.push({
          id: `${testCase.id}-${profileKey}`,
          caseId: testCase.id,
          caseTitle: testCase.title,
          modelKey: profileKey,
          modelName: profile.name,
          category: testCase.category,
          prompt: testCase.prompt,
          output,
          latencyMs: profile.latencyMs + jitter,
          tokens,
          cost: Number(((tokens / 1000) * profile.costPer1k).toFixed(5)),
          ...grade
        });
      });
    });
    return results;
  }

  function summarize(results) {
    const byModel = {};
    results.forEach((result) => {
      if (!byModel[result.modelKey]) {
        byModel[result.modelKey] = {
          modelKey: result.modelKey,
          modelName: result.modelName,
          runs: 0,
          passed: 0,
          totalScore: 0,
          totalLatency: 0,
          totalCost: 0,
          totalTokens: 0
        };
      }
      const bucket = byModel[result.modelKey];
      bucket.runs += 1;
      bucket.passed += result.pass ? 1 : 0;
      bucket.totalScore += result.score;
      bucket.totalLatency += result.latencyMs;
      bucket.totalCost += result.cost;
      bucket.totalTokens += result.tokens;
    });

    return Object.values(byModel).map((bucket) => ({
      modelKey: bucket.modelKey,
      modelName: bucket.modelName,
      runs: bucket.runs,
      passRate: Number((bucket.passed / bucket.runs).toFixed(2)),
      avgScore: Math.round(bucket.totalScore / bucket.runs),
      avgLatencyMs: Math.round(bucket.totalLatency / bucket.runs),
      cost: Number(bucket.totalCost.toFixed(5)),
      tokens: bucket.totalTokens
    }));
  }

  return {
    MODEL_PROFILES,
    gradeOutput,
    makeMockOutput,
    runSuite,
    summarize,
    wordCount,
    estimateTokens
  };
});
