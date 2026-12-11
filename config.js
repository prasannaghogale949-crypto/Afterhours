// Settings you may want to change. Nothing secret belongs in this file.
// The publishable key is PUBLIC by design (every visitor's browser needs it).
// Your data is protected by Row Level Security in Supabase, never by hiding this key.
// NEVER put a service_role / secret key anywhere in this project.
export const CONFIG = {
  SUPABASE_URL: "https://piumdesraxbsnpbdiesy.supabase.co",
  SUPABASE_KEY: "sb_publishable_msug3e0bacX5n9igLm_WsA_MELM7FuD",
  // Replace this placeholder with your Cloudflare Turnstile SITE KEY (public key only).
  TURNSTILE_SITE_KEY: "PASTE_YOUR_TURNSTILE_SITE_KEY_HERE",

  EMAIL_DOMAIN: "afterhours.invalid",   // fake internal email suffix for usernames
  QUESTION_COUNT: 3,                    // must match what get_signup_questions returns
  LEADERBOARD_DAYS: 7,
  CATEGORIES: ["Thoughts", "College Life", "Personal", "Stories", "Confessions", "Ideas", "Other"],
  REPORT_REASONS: {
    1: "Hate speech or harassment",
    2: "Bullying or personal attacks",
    3: "False or misleading information",
    4: "Inappropriate content",
    5: "Spam",
    6: "Other",
  },
};
