# GitHub Pages — web app

The Capacitor app also has a normal web build. Students who cannot or will not install the Android APK can use the web version; Android-only extras (native notification, SMS payment scan, APK install, native file save/share) are not available in a browser, but exams, listening, group chat, daily study/exam, score reports and ordinary browser sharing work.

## One-time GitHub setup

1. Create a GitHub repository and push this project's **source** files. Do not commit `.env`, `node_modules`, `dist`, `android/app/build`, or temporary files.
2. In GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Add **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (Supabase publishable/anon key, never the service-role key)
   - optional `VITE_APP_VERSION_CODE`, `VITE_APP_VERSION_NAME`
4. Push to `main` or `master`, or run **Actions → Deploy web (GitHub Pages) → Run workflow**.
5. The Pages URL is `https://<github-user>.github.io/<repo-name>/`. For a custom domain or a `<user>.github.io` repo, change workflow `BASE_PATH` to `/` (and adjust `BASE_PATH` if the app is mounted in a subfolder).

## Supabase configuration for web

- Add the GitHub Pages URL to Supabase Auth **Site URL / Additional Redirect URLs** if email confirmation is enabled.
- Keep RLS enabled. The web build uses the same Supabase project and publishable key as the APK.
- Supabase Storage CORS normally allows public reads; check that `exam-media` / `app-apk` reads work from the Pages origin.

## Local check

```bash
pnpm install
BASE_PATH=./ pnpm build
```

The output is `dist/`. Add `.nojekyll` in the published output if serving static files without GitHub Actions.
