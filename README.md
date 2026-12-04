# Afterhours 🌙

**A little space to express yourself. Stay anonymous.**

Afterhours is an anonymous blogging platform designed exclusively for college students. It gives students a space to share their thoughts, experiences, opinions, stories, and emotions without revealing their real identities.

## ✨ Features

- **Anonymous Accounts:** Express yourself using an anonymous username.
- **College Verification:** Students verify their college association by answering campus-related questions.
- **Create Blogs:** Write and publish blogs with a title, category, and content.
- **Edit & Delete:** Manage your own published posts.
- **Star Reactions:** Readers can give positive or negative star reactions to blogs.
- **Weekly Leaderboard:** Discover the most appreciated blogs from the past seven days.
- **Badges:** Earn recognition as you contribute more.
- **Report System:** Report inappropriate content for moderator review.
- **Moderation:** Authorized moderators can review reports and take action.

## 🎯 Purpose

Not everyone feels comfortable expressing themselves openly. Afterhours aims to create a space where students can write freely, share different perspectives, and connect through ideas rather than identities.

## 🛠️ Tech Stack

- HTML
- CSS
- JavaScript
- Supabase
  - Authentication
  - PostgreSQL Database
  - Row Level Security (RLS)
  - Database Functions (RPC)

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone YOUR_REPOSITORY_URL
```

### 2. Configure Supabase

1. Create a Supabase project.
2. Open the SQL Editor.
3. Run the backend SQL script provided with the project.
4. Configure authentication settings as required by the application.

### 3. Configure the website

Open `index.html` and add your Supabase project URL and publishable key in the configuration section.

**Important:** Never expose your Supabase service-role key or database secrets in frontend code.

### 4. Run locally

Open `index.html` in your browser, or use a local development server.

## 📁 Project Structure

```text
Afterhours/
│
├── index.html
├── afterhours_final_backend.sql
└── README.md
```

Keep the backend SQL file private if it contains college verification answers. Do not publish it in a public repository.

## 🔐 Privacy & Security

- Real names are not displayed on public profiles.
- College verification is intended to restrict access to the student community.
- Database access is controlled through Supabase Row Level Security.
- Reported content can be reviewed by authorized moderators.

**Note:** Anonymous posting does not guarantee complete anonymity. Authentication and database records may still contain technical identifiers. The college-question verification is a basic access check, not strong proof of student identity.

## 🌱 Project Status

Afterhours is currently a prototype under development. Features, design, and security may change as the project evolves.

## 💜 Our Thought

*Some thoughts are easier to write when nobody knows who is writing them.*

---

Made with curiosity and creativity.
