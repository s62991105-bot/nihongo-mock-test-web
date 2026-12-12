# Nihongo Mock Test (NAT-TEST & JLPT Exam APK)

A complete NAT-TEST & JLPT mock exam mobile & web platform built with **React + TypeScript + Tailwind CSS + Capacitor Android + Supabase**.

## Features

- **Student Portal**:
  - Sign Up with Full Name, Email, Phone, Password, Target Level, Batch, and **Passport Photo** (printed on the Marksheet).
  - Auto-generated NAT-style **Examinee Number**.
  - Timed NAT-TEST & JLPT mock exams with Section navigation, Question flagging, Reading passages, and Listening Audio player (supports uploaded MP3/WAV/M4A files + Japanese TTS voice fallback).
- **NAT-TEST Style Score Report (Marksheet)**:
  - Recreates the official NAT-TEST 成績表 layout: Candidate photo & details, Host Organization & Red Hanko Stamp, 3 QR codes (`Web Site`, `Result`, `Study Guide`), Total & Sectional Score table, `合格 PASS` / `不合格 FAIL` stamp, and 14-row Question Breakdown table with dual-color green/red percentage bars.
  - Export & Share as **PNG** or **PDF** (supports native Android Share/Save via Capacitor).
- **Host / Admin Panel** (Default PIN: `2026`):
  - View all signed-up students with full details, photos, examinee numbers, and exam histories.
  - View all exam submissions, scores, pass/fail status, open any student's marksheet, and **Export CSV**.
  - Create/Edit/Publish Exams and Questions (including uploading Listening audio & question images).
  - Customize Host Organization name, red stamp text, QR URLs, and Host PIN.

## Connecting Online Multi-Device Backend (Supabase)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in Supabase and run the SQL inside `supabase/schema.sql`.
3. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. (Optional) Open **Host Panel -> Settings & Cloud** and click **Seed N5 Sample Exams to Cloud**.

## Building the Android APK

### Option 1: GitHub Actions (Recommended — Zero Local SDK Setup)
1. Push this project to a GitHub repository.
2. (Optional) Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in **Repo Settings -> Secrets -> Actions**.
3. Go to **Actions -> Build Nihongo Mock Test APK** and download the `Nihongo-Mock-Test-debug-apk` artifact.

### Option 2: Local Android Studio / Gradle
```bash
pnpm install
pnpm build
pnpm exec cap sync android
cd android && ./gradlew assembleDebug
```
The APK will be generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
