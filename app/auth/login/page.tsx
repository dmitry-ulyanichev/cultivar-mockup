import AuthPage from '../auth-page';

export const metadata = { title: 'Sign in' };

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[] | undefined;
    next?: string | string[] | undefined;
  }>;
}) {
  return <AuthPage mode="login" searchParams={searchParams} />;
}
