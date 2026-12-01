// Supabase Edge Function entry point (Deno). All the logic lives in handler.ts, tested under Node.
import { handleWebhook } from './handler.ts';

Deno.serve((req) =>
  handleWebhook(req, {
    resendApiKey: Deno.env.get('RESEND_API_KEY') ?? '',
    webhookSecret: Deno.env.get('WEBHOOK_SECRET') ?? '',
    to: Deno.env.get('NOTIFY_TO') ?? 'labsstartupnation@gmail.com',
    from: Deno.env.get('NOTIFY_FROM') ?? 'LSN <onboarding@resend.dev>',
    supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
  }),
);
