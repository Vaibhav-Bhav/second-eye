import 'dotenv/config';
export declare const env: {
    NODE_ENV: "development" | "staging" | "production";
    PORT: string;
    SUPABASE_URL: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
    SUPABASE_ANON_KEY: string;
    JWT_SECRET: string;
    RAZORPAY_KEY_ID: string;
    RAZORPAY_KEY_SECRET: string;
    RESEND_API_KEY?: string | undefined;
    WHATSAPP_CLOUD_API_TOKEN?: string | undefined;
    WHATSAPP_CLOUD_API_PHONE_ID?: string | undefined;
    OWNER_WHATSAPP_NUMBER_1?: string | undefined;
    OWNER_WHATSAPP_NUMBER_2?: string | undefined;
};
