"use client"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "@tanstack/react-query"
import { Button } from "@tohuhono/ui/button"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@tohuhono/ui/form"
import { Input } from "@tohuhono/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@tohuhono/ui/input-otp"
import { toast } from "@tohuhono/ui/toast"
import { cn } from "@tohuhono/utils"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useOberonNavigation } from "../hooks/use-oberon"
import { rpc } from "../lib/rpc-client"

const LoginSchema = z.object({
  email: z.email(),
  token: z.string().max(6).optional(),
})

function useLogin({
  callbackUrl,
  email: initialEmail,
  token: initialToken,
}: {
  callbackUrl: string
  email: string
  token: string
}) {
  const { navigate } = useOberonNavigation()
  const form = useForm<z.infer<typeof LoginSchema>>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: initialEmail,
      token: initialToken,
    },
  })

  const [sent, setSent] = useState(!!initialEmail && !!initialToken)
  const send = useMutation(
    rpc.public.signIn.mutationOptions({
      onSuccess: (_, { email }) => {
        form.resetField("token")
        setSent(true)
        toast({ title: "Token sent to " + email, description: "Please check your emails" })
      },
      onError: () => form.setError("email", { message: "Could not send token" }),
    }),
  )
  const authenticate = useMutation({
    mutationFn: async ({ email, token }: z.infer<typeof LoginSchema>) => {
      const response = await fetch("/cms/api/auth/sign-in/email-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, otp: token ?? "" }),
      })
      if (!response.ok) throw new Error("Authentication failed")
    },
    onSuccess: () => navigate(callbackUrl || "/cms/pages"),
    onError: () =>
      form.setError("token", { message: "Authentication failed. Check your token and try again." }),
  })
  return {
    form,
    sent,
    sending: send.isPending || authenticate.isPending,
    sendOnClick: form.handleSubmit(({ email }) => send.mutate({ email })),
    tokenOnClick: form.handleSubmit((data) => authenticate.mutate(data)),
  }
}

export function Login(props: { callbackUrl: string; email: string; token: string }) {
  const { form, sent, sending, sendOnClick, tokenOnClick } = useLogin(props)
  return (
    <div className="grid h-screen place-content-center gap-3">
      <Form {...form}>
        <form className="contents">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email address</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage role="alert" />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="token"
            render={({ field }) => (
              <FormItem className={cn(sent ? "visible animate-fade-in" : "hidden")}>
                <FormLabel>OTP Token</FormLabel>
                <FormControl>
                  <InputOTP maxLength={6} {...field}>
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />

                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                </FormControl>
                <FormMessage role="alert" />
              </FormItem>
            )}
          />
          {!sent && (
            <Button disabled={sending} variant="default" onClick={sendOnClick}>
              Sign in
            </Button>
          )}

          <Button
            disabled={sending}
            className={cn(
              "pt-2",
              sent ? "visible animate-fade-in" : "collapse",
              sending ? "transition-none" : "transition-opacity",
            )}
            onClick={tokenOnClick}
          >
            Complete Sign in
          </Button>

          <Button
            disabled={sending}
            className={cn(
              "animate-fade-in-half duration-1000",
              sent ? "visible" : "collapse",
              sending ? "transition-none" : "transition-opacity",
            )}
            variant="secondary"
            onClick={sendOnClick}
          >
            Resend OTP Token
          </Button>
        </form>
      </Form>
    </div>
  )
}
