const DEFAULT_HASHTAGS = ["AIautomation", "DataEngineering", "BusinessProductivity"];

export function createStubDraft(source) {
  if (source.type === "manual") {
    const input = source.record;
    const pillar = input.category || "AI automation";
    const angle = input.tools_used
      ? `A practical lesson from using ${input.tools_used}`
      : "Turning real work into a practical automation lesson";

    return {
      detected_activity: input.raw_input,
      pillar,
      angle,
      draft: [
        "A useful LinkedIn post usually starts with real work, not a trend.",
        "",
        `Recent activity: ${input.raw_input}`,
        "",
        "The practical lesson is to connect the technical detail to a business outcome: less manual effort, cleaner data, or a workflow that is easier to repeat.",
        "",
        "That is where AI automation and data engineering create value. They work best when the process is clear before the tool is added.",
      ].join("\n"),
      short_version: `Real activity: ${input.raw_input}`,
      cta: "What workflow in your business still depends too much on manual follow-up?",
      hashtags: DEFAULT_HASHTAGS,
      quality_score: 7,
    };
  }

  if (source.type === "github") {
    const activity = source.record;
    return {
      detected_activity: `${activity.repo_name}: ${activity.commit_message}`,
      pillar: "Build in public",
      angle: "A technical change as a business productivity lesson",
      draft: [
        "Small engineering changes can create large workflow improvements.",
        "",
        `I recently worked on: ${activity.commit_message}`,
        "",
        "The useful part is not the commit itself. It is the system thinking behind it: make the process clearer, reduce repeated work, and create a foundation that is easier to maintain.",
        "",
        "That is the same pattern behind good AI automation and data engineering work. The implementation matters, but the real goal is a better operating system for the business.",
      ].join("\n"),
      short_version: `Build-in-public note from ${activity.repo_name}: ${activity.commit_message}`,
      cta: "What technical change recently made your work easier to repeat?",
      hashtags: ["BuildInPublic", ...DEFAULT_HASHTAGS.slice(0, 2)],
      quality_score: 7,
    };
  }

  const topic = source.record;
  return {
    detected_activity: "No recent activity detected. Fallback topic used.",
    pillar: topic.pillar,
    angle: topic.angle || "Practical business lesson",
    draft: [
      `${topic.topic}.`,
      "",
      "The practical point is simple: automation is not valuable because it uses AI. It is valuable when it removes friction from a process that matters.",
      "",
      "For business teams, that usually means cleaner handoffs, better data, faster decisions, and fewer repetitive checks.",
      "",
      "Start with the workflow. Then choose the automation layer that makes the workflow more reliable.",
    ].join("\n"),
    short_version: `${topic.topic}: start with the workflow, then automate.`,
    cta: "Where would one cleaner workflow save your team time this month?",
    hashtags: DEFAULT_HASHTAGS,
    quality_score: 7,
  };
}

