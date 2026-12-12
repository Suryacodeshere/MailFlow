// Isolate the SMTP transport from NextAuth's optional email-provider peer.
declare module 'mailflow-smtp' {
  import nodemailer from 'nodemailer';
  export default nodemailer;
}
