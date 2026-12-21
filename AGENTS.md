# Cyborg Robotics — Agent Instructions

Private Next.js App Router app with React 19, TypeScript, Tailwind CSS, public enquiry/registration flows, and admin/trainer dashboards.

## Project facts
- Data: Firebase Firestore via client and Admin SDK; no ORM.
- Auth: Firebase Auth. Server patterns include verified ID tokens and the `cyborg_session` cookie; inspect each route. Staff role checks: `src/lib/enquire-form-access.ts`.
- Email: Nodemailer with Gmail SMTP in `src/lib/mailer.ts`.
- Validation: project helpers such as `src/lib/free-trial-validation.ts`; no Zod dependency or shared Zod convention found.
- Rate limits: no shared limiter found. `src/app/api/cloudinary-signature/route.ts` has a per-process limiter for that route only; don’t reuse it as general protection.
- Node: no `.nvmrc`, `.node-version`, or `engines` pin. Check deployment config; don’t infer production from local Node.
- No `.env.example` exists. Never read, create, or edit real `.env*` files.

## Working style
- Inspect affected code and neighbours; follow conventions and make the smallest focused change.
- State behavior-affecting assumptions. Ask only when a missing decision blocks safe progress.
- Don’t overwrite unrelated user changes. Don’t commit, push, or rewrite history unless asked.
- Use npm only; `package-lock.json` changes only when required by dependency changes.

## Commands
- Dev `npm run dev`; install `npm ci`; lint `npm run lint` (`eslint .`); types `npx tsc --noEmit`; build `npm run build`; tests `npm test` (`vitest run`).
- Don’t run tests or builds unless asked. Report exactly which checks ran and their results.

## Security
- Never run commands against production services/data. Use local/dev only; no destructive DB commands or migrations unless explicitly requested.
- Never weaken auth, authorization, validation, rate limits, or CORS. Public enquiry, registration, and auth endpoints need appropriate server-side rate limiting; inspect existing protections first.
- Validate all route/action input at the boundary. Check identity and role before protected data access; return generic errors where needed.
- Treat exported Server Actions as public APIs: auth, authorization, and validation must happen inside each action.
- Cookie-authenticated mutating routes must verify `Origin` or use equivalent CSRF protection.
- Never log PII, tokens, payment details, or full request bodies. Keep secrets server-side; no `NEXT_PUBLIC_` prefix for secrets.
- Uploads: validate type, size, and ownership; don’t trust client filenames or MIME types.
- Payments: verify webhook signatures and make handlers idempotent.
- Don’t statically cache authenticated/admin data. Use dynamic or `no-store` behavior and review revalidation.

## Code and UI
- Strict TypeScript; no `any`, `@ts-ignore`, or unjustified non-null assertions. Type API payloads.
- Server Components by default; keep client boundaries low. Fetch sensitive data server-side and pass only needed fields.
- Check installed Next.js APIs and follow existing patterns. Reuse Tailwind tokens/components; preserve public metadata and SEO. Use `next/image` and `next/link`.
- Add no dependency unless needed; explain size, maintenance, and alternatives.
- Cover loading, empty, error, and mobile states. Use semantic, labelled, keyboard-accessible controls, visible focus, and sufficient contrast.

## Completion and report
- Review relevant states and sensitive paths. When checks are requested, run relevant lint/type checks; run builds only when asked.
- Report behavior change, files changed, checks/results, and known limitations or skipped checks. Never claim an unrun check passed.
