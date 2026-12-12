import { getServerSession } from 'next-auth/next';
import { redirect } from 'next/navigation';
import Brand from '@/components/Brand';
import LoginButton from '@/components/LoginButton';

export default async function Home() {
  if (await getServerSession()) redirect('/dashboard');
  return (
    <main className="grid min-h-dvh bg-[#fafbf7] p-3 sm:p-5 lg:grid-cols-2">
      <section className="relative isolate flex min-h-72 flex-col overflow-hidden rounded-3xl bg-[#dcefe4] p-7 sm:p-12 lg:p-[5vw]">
        <Brand/>
        <h1 className="mt-8 text-4xl font-semibold leading-[1.04] tracking-[-.055em] sm:text-5xl lg:mt-[11vh] lg:text-[5.1vw]">
          Write now.<br/>Send <em className="font-serif font-normal text-pine">on time.</em>
        </h1>
        <svg aria-hidden="true" viewBox="0 0 660 410" className="absolute inset-x-0 bottom-0 -z-10 h-auto max-h-[54%] w-full" preserveAspectRatio="none">
          <circle cx="510" cy="240" r="114" fill="#ffce83"/>
          <path fill="#a2cfb7" d="M0 176Q95 165 268 275T660 209V410H0"/>
          <path fill="#599c81" d="M0 345Q198 364 387 259T660 208V410H0"/>
          <path fill="#196b58" d="M0 222Q112 207 292 322T660 318V410H0"/>
          <path fill="#103f38" d="M0 397Q168 444 397 332T660 278V410H0"/>
          <path d="M-20 127C114 328 344 123 232 117S192 292 424 90" stroke="#166250" strokeWidth="2.5" strokeDasharray="7 9" strokeLinecap="round" fill="none"/>
          <g transform="translate(404 74) rotate(-12)">
            <path fill="#fff" d="M0 0L167 -27 88 84 61 28Z"/>
            <path fill="#418d75" d="M61 28L167 -27 45 79Z"/>
            <path fill="#11483f" d="M45 79L77 60 61 28Z"/>
          </g>
        </svg>
      </section>
      <section className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Sign in to MailFlow</h2>
          <p className="mt-4 mb-8 leading-7 text-slate-600">Schedule individual emails or import a CSV to send a batch at your own pace.</p>
          <LoginButton/>
          <p className="mt-5 text-center text-sm text-slate-500">New here? Your first sign-in creates your account.</p>
        </div>
      </section>
    </main>
  );
}
