"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    }
  });

  const onSubmit = async (values: LoginFormValues) => {
    await authClient.signIn.email({
      email: values.email,
      password: values.password,
      callbackURL: "/"
    },
    {
      onSuccess: () => { router.push("/"); },
      onError: (ctx) => { toast.error(ctx.error.message); }
    })
  }

  const signInGithub = () => {
    authClient.signIn.social({
      provider: 'github',
      fetchOptions: {
        onSuccess: () => { router.push("/") },
        onError: (error) => { toast.error(error.error.message) }
      }
    })
  }

  const signInGoogle = () => {
    authClient.signIn.social({
      provider: 'google',
      fetchOptions: {
        onSuccess: () => { router.push("/") },
        onError: (error) => { toast.error(error.error.message) }
      }
    })
  }

  const isPending = form.formState.isSubmitting;

  return (
    <div className="flex flex-col gap-6 w-full max-w-md mx-auto">
      <Card className="bg-[#0b0b0e] border-[#232323] shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden">
        <div className="h-1 w-full bg-[#E1C4E9]/30" />
        <CardHeader className="pt-8 text-center">
          <CardTitle className="text-2xl font-bold tracking-tight text-white">
            Welcome Back
          </CardTitle>
          <CardDescription className="text-gray-500">
            Securely log in to your Shinrai account
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 p-8">
          <div className="grid grid-cols-2 gap-4">
            <Button 
              variant="outline" 
              onClick={signInGithub} 
              className="bg-transparent border-[#232323] text-gray-300 hover:bg-[#232323] hover:text-white transition-all duration-200" 
              type="button" 
              disabled={isPending}
            >
              <Image alt="Github" src="/logo/github.png" width={20} height={20} className="mr-2 brightness-0 invert" />
              Github
            </Button>
            <Button 
              variant="outline" 
              onClick={signInGoogle} 
              className="bg-transparent border-[#232323] text-gray-300 hover:bg-[#232323] hover:text-white transition-all duration-200" 
              type="button" 
              disabled={isPending}
            >
              <Image alt="Google" src="/logo/google.png" width={20} height={20} className="mr-2" />
              Google
            </Button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#232323]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#0b0b0e] px-2 text-gray-500">Or continue with</span>
            </div>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-gray-400">Email Address</FormLabel>
                    <FormControl>
                      <Input className="bg-black/40 border-[#232323] focus:border-[#E1C4E9] text-white" placeholder="name@example.com" {...field} />
                    </FormControl>
                    <FormMessage className="text-rose-400" />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel className="text-gray-400">Password</FormLabel>
                      <Link href="#" className="text-xs text-[#E1C4E9] hover:underline">Forgot password?</Link>
                    </div>
                    <FormControl>
                      <Input type="password" className="bg-black/40 border-[#232323] focus:border-[#E1C4E9] text-white" placeholder="••••••••" {...field} />
                    </FormControl>
                    <FormMessage className="text-rose-400" />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full bg-[#E1C4E9] text-[#070709] hover:bg-white font-semibold transition-colors pt-2" disabled={isPending}>
                {isPending ? "Authenticating..." : "Sign In"}
              </Button>
            </form>
          </Form>
          <p className="text-center text-sm text-gray-500">
            New to Shinrai?{" "}
            <Link href="/signup" className="text-[#E1C4E9] hover:underline underline-offset-4 font-medium">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}