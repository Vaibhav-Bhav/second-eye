interface SendEmailInput {
    to: string;
    subject: string;
    html: string;
}
export declare function sendEmail({ to, subject, html }: SendEmailInput): Promise<void>;
export {};
