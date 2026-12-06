import { LOGIN_SPLASH_BOOTSTRAP_SCRIPT } from "@/lib/loginSplash";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: LOGIN_SPLASH_BOOTSTRAP_SCRIPT }} />
      {children}
    </>
  );
}
