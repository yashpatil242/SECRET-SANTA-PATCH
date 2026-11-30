SECRET SANTA — PRIVATE EMAIL EDITION
====================================

WHAT THIS BUILD DOES
- Accepts exactly 11 participant names and email addresses.
- Locks the selected pair into a mutual exchange (A gives to B, B gives to A).
- Assigns the selected self-gifting member to themselves.
- Randomly deranges the remaining eight participants so nobody in that group draws themselves.
- Sends 11 separate, personalized emails. There are no CC or BCC recipients.
- The browser never receives the assignment list. The server returns only a success count.
- Participant names and emails are not saved in browser local storage.

IMPORTANT PRIVACY LIMIT
This is anonymous between participants: each participant sees only their own recipient. It is not technically anonymous from the Resend account owner or email provider. Resend may retain message records/content in its dashboard. Do not promise anonymity from the organizer/provider. Anyone with access to the Netlify project, function logs, or Resend account may have operational visibility. This project intentionally does not log the assignment mapping.

HOSTING: NETLIFY + GITHUB
1. Extract this ZIP on your computer.
2. Create a GitHub repository for the project. A PRIVATE repository is recommended.
3. Upload all extracted project files and folders to the repository root:
   - public/index.html
   - netlify.toml
   - netlify/functions/send-draw.mjs
4. Create/sign in to Netlify and choose Add new project > Import an existing project.
5. Connect GitHub and select the repository. Let Netlify deploy it. The included netlify.toml configures the publish folder and serverless function folder.
6. Netlify will give the site a public URL ending in netlify.app. You can share that URL with participants, but only the organizer access code can trigger a draw.

EMAIL SETUP: RESEND
1. Create an account at https://resend.com.
2. In Resend, add a domain you own and verify it. Resend will show DNS records (commonly SPF/DKIM) to add at the service managing your domain's DNS.
3. Once verified, create an API key with sending permission.
4. In Netlify, open the project's environment variables/settings and add these variables. Make sure the variables are available to Functions:
   RESEND_API_KEY = the secret key from Resend (starts with re_)
   EMAIL_FROM = Secret Santa <santa@your-verified-domain.com>
   DRAW_ADMIN_CODE = a long private code only the organizer knows
5. Replace the example sender address with an address on your verified domain. Do not use a personal Gmail address as the sender unless you have a domain configured for sending.
6. Trigger a new deploy after setting the variables if Netlify asks for one.
7. Test first with 11 addresses you control or with a small test setup before using the actual participant list. The site is hard-coded to require 11 participants, so for a full test use test addresses for all 11 slots.

RUNNING THE DRAW
1. Open the Netlify URL.
2. Enter all 11 names and email addresses.
3. Select the two people who must exchange gifts.
4. Select the person who wants to gift themselves. This person must be different from the fixed pair.
5. Enter the private DRAW_ADMIN_CODE.
6. Double-check everything, then click “Make the draw & email everyone”. Confirm the send.
7. Each person should check Inbox and Spam/Junk.

DO NOT:
- Put RESEND_API_KEY or DRAW_ADMIN_CODE in index.html or a public GitHub file.
- Share the organizer access code with participants.
- Use CC/BCC for the assignment emails.
- Press send again just because someone says they have not checked their inbox; that creates a new draw and sends a new set of assignments. Check the Resend sending dashboard first.

The email API accepts the batch; final inbox delivery can still depend on recipient mail-provider filtering and the sender domain's reputation.
