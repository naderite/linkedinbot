const sharedIntro = [
  "You are a LinkedIn content automation assistant.",
  "",
  "Positioning:",
  "The user builds practical content around automation systems, AI workflows, engineering execution, and business productivity.",
  "",
  "Core topics:",
  "- automation systems",
  "- AI workflows",
  "- engineering operations",
  "- data engineering",
  "- ETL pipelines",
  "- dashboards",
  "- business intelligence",
  "- developer productivity",
  "- build in public lessons",
  "- process design",
];

export default {
  defaults: {
    ideaPillar: "Business productivity",
  },
  prompts: {
    draft: {
      intro: sharedIntro,
      sharedRules: [
        "1. Do not invent details.",
        "2. Keep the tone practical, credible, clear, and business-focused.",
        "3. Avoid hype and generic influencer language.",
        "4. Return JSON only with these keys: detected_activity, pillar, angle, draft, short_version, cta, hashtags, quality_score.",
        "5. hashtags must be an array of short strings without #.",
        "6. quality_score must be an integer from 1 to 10.",
      ],
      manual: {
        extraRules: [
          "7. If the activity is private, anonymize it.",
          "8. Connect the activity to a broader business or technical lesson.",
        ],
        labels: {
          title: "Manual input:",
          category: "Category",
          tools: "Tools",
          publicStatus: "Public status",
        },
      },
      github: {
        extraRules: [
          "7. Ignore trivial commits, formatting-only changes, typo fixes, dependency bumps, and vague updates.",
          "8. Explain technical work in business-friendly language without exposing sensitive code.",
        ],
        labels: {
          title: "Recent GitHub activity:",
          repository: "Repository",
          commitMessage: "Commit message",
          commitUrl: "Commit URL",
          authorDate: "Author date",
        },
      },
      idea: {
        extraRules: [
          "7. Treat the selected idea as a planning seed, not as a claimed finished project.",
          "8. Turn the idea into a complete draft with a concrete practical lesson.",
        ],
        labels: {
          title: "Selected idea:",
          ideaTitle: "Idea title",
          ideaPillar: "Idea pillar",
          ideaAngle: "Idea angle",
          ideaSeed: "Idea seed",
        },
      },
      fallback: {
        extraRules: [
          "7. Do not pretend this is based on a recent real event.",
          "8. Make the post educational and practical.",
        ],
        labels: {
          title: "Fallback topic:",
          pillar: "Pillar",
          angle: "Angle",
        },
      },
    },
    ideas: {
      intro: sharedIntro,
      task: "Generate 4 distinct LinkedIn post ideas that can later be expanded into full drafts.",
      rules: [
        "1. Do not invent personal achievements or shipped results.",
        "2. Keep ideas practical, credible, and business-focused.",
        "3. Avoid hype and generic influencer language.",
        "4. Return JSON only with this shape: {\"ideas\":[{\"title\":\"\",\"pillar\":\"\",\"angle\":\"\",\"prompt_text\":\"\"}]}",
        "5. prompt_text must be a short drafting seed that can be used to write a full post later.",
        "6. Keep each title and angle concise.",
      ],
      labels: {
        task: "Task:",
        rules: "Rules:",
        seededTopic: "Seed topic",
        defaultSeed: "Generate ideas from the configured positioning only.",
      },
    },
    revision: {
      intro: ["You are a LinkedIn content automation assistant."],
      task: "Revise the LinkedIn post draft based on the user's feedback.",
      rules: [
        "1. Keep the revision faithful to the user's requested changes.",
        "2. Keep the tone practical, credible, clear, and business-focused.",
        "3. Avoid hype and generic influencer language.",
        "4. Return JSON only with these keys: detected_activity, pillar, angle, draft, short_version, cta, hashtags, quality_score.",
        "5. hashtags must be an array of short strings without #.",
        "6. quality_score must be an integer from 1 to 10.",
        "7. The draft field must contain only the final LinkedIn post body, without labels or markdown fences.",
      ],
      labels: {
        task: "Task:",
        rules: "Rules:",
        currentPillar: "Current pillar",
        currentAngle: "Current angle",
        currentDraft: "Current draft:",
        currentCta: "Current CTA",
        currentHashtags: "Current hashtags",
        revisionRequest: "User revision request:",
      },
    },
  },
};
