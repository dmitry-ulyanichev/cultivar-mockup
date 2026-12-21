import AuthPage from '../auth-page';

export const metadata = { title: 'Register' };

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[] | undefined;
    next?: string | string[] | undefined;
  }>;
}) {
  return <AuthPage mode="register" searchParams={searchParams} />;
}
