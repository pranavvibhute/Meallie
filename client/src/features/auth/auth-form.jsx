import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/shared/feedback';
import { Field } from '@/components/shared/field';
import { authenticationSchema } from './auth-schema';
import { useAuthenticate } from './auth-hooks';

export function AuthForm({ register }) {
  const { authenticate, error } = useAuthenticate(register);
  const form = useForm({ resolver: zodResolver(authenticationSchema(register)) });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(authenticate);

  return (
    <form noValidate onSubmit={submit} className="panel auth-card">
      <h1>{register ? 'Join your food business' : 'Welcome back'}</h1>
      <p className="muted">{register ? 'Use the invitation shared by your food provider.' : 'Sign in to your Meallie account.'}</p>
      {register && <Field label="Name" error={errors.name?.message}><input required autoComplete="name" {...form.register('name')} /></Field>}
      <Field label="Email" error={errors.email?.message}><input required type="email" autoComplete="email" {...form.register('email')} /></Field>
      <Field label="Password" error={errors.password?.message}><input required type="password" autoComplete={register ? 'new-password' : 'current-password'} {...form.register('password')} /></Field>
      {register && <Field label="Invitation code" error={errors.inviteCode?.message}><input required {...form.register('inviteCode')} /></Field>}
      {error && <Feedback>{error}</Feedback>}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
      </Button>
      <p className="muted text-sm">
        {register ? 'Already have an account? ' : 'Have an invitation? '}
        <Link className="underline font-semibold" to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Join Meallie'}</Link>
      </p>
    </form>
  );
}
