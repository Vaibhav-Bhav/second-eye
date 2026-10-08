-- ============================================================================
-- 0010_payment_method_columns.sql
-- Add payment_method column to orders and invoices for tracking granular
-- payment channels (Cash, UPI, Debit / Credit Card, Netbanking, etc.)
-- ============================================================================

alter table orders
  add column if not exists payment_method varchar(50);

alter table invoices
  add column if not exists payment_method varchar(50);
