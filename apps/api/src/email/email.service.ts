import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.GMAIL_USER,
          pass: process.env.GMAIL_APP_PASSWORD,
        },
      });
      this.logger.log(`Gmail SMTP configured for ${process.env.GMAIL_USER}`);
    }
  }

  async sendEmail(to: string, subject: string, html: string): Promise<boolean> {
    if (!to) return false;

    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: `"City Parking India" <${process.env.GMAIL_USER}>`,
          to,
          subject,
          html,
        });
        this.logger.log(`Email sent via Gmail SMTP to ${to}`);
        return true;
      } catch (err) {
        this.logger.error(`Gmail SMTP failed for ${to}: ${err}`);
      }
    }

    if (process.env.RESEND_API_KEY) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'City Parking India <onboarding@resend.dev>',
            to: [to],
            subject,
            html,
          }),
        });
        if (!res.ok) {
          const text = await res.text();
          this.logger.warn(`Resend API error (${res.status}) sending to ${to}: ${text}`);
          return false;
        }
        this.logger.log(`Email sent via Resend to ${to}`);
        return true;
      } catch (err) {
        this.logger.warn(`Resend fetch failed for ${to}: ${err}`);
        return false;
      }
    }

    this.logger.warn(`No email provider configured (set GMAIL_USER/GMAIL_APP_PASSWORD or RESEND_API_KEY). Target: ${to}`);
    return false;
  }
}
