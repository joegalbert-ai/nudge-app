import { Resend } from "resend";
import type { Invoice, User, Client, InvoiceItem, EmailTemplates } from "./types";

const resend = new Resend(process.env.RESEND_API_KEY);

type InvoiceWithRelations = Invoice & {
  clients: Client;
  invoice_items: InvoiceItem[];
};

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function getTotal(invoice: InvoiceWithRelations): number {
  return (invoice.invoice_items || []).reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );
}

function replaceTemplateVars(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(
    /\{\{(\w+)\}\}/g,
    (_, key) => vars[key] || `{{${key}}}`
  );
}

export async function sendInvoiceEmail(
  invoice: InvoiceWithRelations,
  user: User,
  appUrl: string
): Promise<{ id: string } | null> {
  const total = getTotal(invoice);
  const payUrl = `${appUrl}/pay/${invoice.id}`;
  const amount = formatAmount(total);
  const dueDate = new Date(invoice.due_date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
      <h2 style="color: #111; margin-bottom: 24px;">Invoice #${invoice.invoice_number}</h2>
      <p>Hi ${invoice.clients.name},</p>
      <p>${user.name}${user.business_name ? ` (${user.business_name})` : ""} has sent you an invoice for <strong>${amount}</strong>.</p>
      <p><strong>Due date:</strong> ${dueDate}</p>
      ${invoice.notes ? `<p><strong>Notes:</strong> ${invoice.notes}</p>` : ""}
      <div style="margin: 32px 0;">
        <a href="${payUrl}" style="background: #111; color: #fff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Pay ${amount}</a>
      </div>
      <p style="color: #666; font-size: 14px;">Questions? Reply to this email and it will go directly to ${user.name}.</p>
      <p style="color: #999; font-size: 12px; margin-top: 40px;">Powered by Nudge — invoice autopilot for freelancers</p>
    </div>
  `;

  try {
    const result = await resend.emails.send({
      from: "invoices@resend.dev",
      replyTo: user.reply_to_email,
      to: invoice.clients.email,
      subject: `Invoice #${invoice.invoice_number} from ${user.name} — ${amount} due ${new Date(invoice.due_date).toLocaleDateString()}`,
      html,
    });
    return result.data;
  } catch (error) {
    console.error("Failed to send invoice email:", error);
    return null;
  }
}

export async function sendFollowUpEmail(
  invoice: InvoiceWithRelations,
  user: User,
  emailType: "followup_day3" | "followup_day7" | "followup_day14",
  appUrl: string
): Promise<{ id: string } | null> {
  const total = getTotal(invoice);
  const payUrl = `${appUrl}/pay/${invoice.id}`;
  const amount = formatAmount(total);
  const dueDate = new Date(invoice.due_date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const templateVars = {
    client_name: invoice.clients.name,
    invoice_number: invoice.invoice_number,
    amount,
    due_date: dueDate,
    freelancer_name: user.name,
    payment_link: payUrl,
  };

  const templates = user.email_templates as EmailTemplates | undefined;
  const customTemplate = templates?.[emailType];

  let subject: string;
  let bodyText: string;

  if (customTemplate) {
    subject = replaceTemplateVars(customTemplate.subject, templateVars);
    bodyText = replaceTemplateVars(customTemplate.body, templateVars);
  } else {
    if (emailType === "followup_day3") {
      subject = `Quick note on Invoice #${invoice.invoice_number}`;
      bodyText = `Hi ${invoice.clients.name},\n\nJust a heads up — Invoice #${invoice.invoice_number} for ${amount} came due a few days ago.\n\nNo stress if it slipped through — things get busy. You can pay here whenever it's convenient:\n\n${payUrl}\n\nLet me know if you have any questions about the invoice.\n\nThanks,\n${user.name}`;
    } else if (emailType === "followup_day7") {
      subject = `Invoice #${invoice.invoice_number} is now 7 days overdue`;
      bodyText = `Hi ${invoice.clients.name},\n\nFollowing up on Invoice #${invoice.invoice_number} for ${amount}, which was due on ${dueDate}.\n\nThis is now 7 days past due. If there's an issue with the invoice or you need to discuss payment timing, I'm happy to chat — just reply to this email.\n\nOtherwise, here's the payment link:\n\n${payUrl}\n\nAppreciate you taking care of this.\n\n${user.name}`;
    } else {
      subject = `Final notice — Invoice #${invoice.invoice_number} (${amount})`;
      bodyText = `Hi ${invoice.clients.name},\n\nThis is a final notice for Invoice #${invoice.invoice_number} — ${amount} — now 14 days overdue.\n\nI've reached out a few times and haven't heard back. I'd like to resolve this without any further steps.\n\nPlease arrange payment here:\n\n${payUrl}\n\nIf I don't hear back within the next few days, I'll need to explore other options.\n\n${user.name}`;
    }
  }

  const html = `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 40px 20px;"><p style="white-space: pre-wrap; line-height: 1.7;">${bodyText.replace(/\n/g, "<br>")}</p></div>`;

  try {
    const result = await resend.emails.send({
      from: "invoices@resend.dev",
      replyTo: user.reply_to_email,
      to: invoice.clients.email,
      subject,
      html,
    });
    return result.data;
  } catch (error) {
    console.error(`Failed to send ${emailType} email:`, error);
    return null;
  }
}

export async function sendPaidNotificationEmail(
  invoice: InvoiceWithRelations,
  user: User
): Promise<{ id: string } | null> {
  const total = getTotal(invoice);
  const amount = formatAmount(total);

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 60px 20px; color: #111;">
      <p style="font-size: 18px; font-weight: 600; margin-bottom: 16px;">Good news.</p>
      <p style="font-size: 16px; line-height: 1.7;">${invoice.clients.name} just paid Invoice #${invoice.invoice_number} — ${amount}.</p>
      <p style="font-size: 16px; line-height: 1.7;">The money is on its way to your account.</p>
      ${invoice.paid_at ? `<p style="color: #666; font-size: 13px; margin-top: 32px;">If this was one you'd already written off, well. That's what we're here for.</p>` : ""}
    </div>
  `;

  try {
    const result = await resend.emails.send({
      from: "invoices@resend.dev",
      to: user.email,
      subject: `💸 ${invoice.clients.name} just paid you ${amount}`,
      html,
    });
    return result.data;
  } catch (error) {
    console.error("Failed to send paid notification email:", error);
    return null;
  }
}
