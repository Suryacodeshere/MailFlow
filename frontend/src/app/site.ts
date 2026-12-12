// Keep canonical links, crawler directives and social cards on the same origin.
export const site = new URL(process.env.NEXTAUTH_URL || 'https://mailflow-surya.vercel.app');
export const repository = 'https://github.com/Suryacodeshere/MailFlow';
export const description = 'Schedule personalized emails, pace a CSV campaign, and track delivery in MailFlow. Try the interactive demo without an account.';
