import { Resend } from 'resend';
import { supabase, supabaseAdmin } from '../config/supabase';

const resend = new Resend(process.env.RESEND_API_KEY || 're_mock_key');

export async function sendOrderConfirmationEmails(orderId: string) {
  try {
    const dbClient = supabaseAdmin || supabase;
    const { data: order, error } = await dbClient
      .from('orders')
      .select(`
        *,
        addresses (*),
        users (*),
        order_items (
          *,
          product_variants (
            products (product_name)
          )
        )
      `)
      .eq('id', orderId)
      .single();

    if (error || !order) {
      console.warn('[Resend] Order not found for email confirmation:', orderId, error?.message);
      return;
    }

    const shippingAddress = Array.isArray(order.addresses) ? order.addresses[0] : (order.addresses || {});
    const customer = Array.isArray(order.users) ? order.users[0] : (order.users || {});
    const recipientEmail = order.customer_email || shippingAddress?.email || customer?.email;
    const orderNumber = order.order_number || order.id.slice(0, 8);
    const totalAmount = Number(order.grand_total || order.total_amount || 0).toLocaleString('en-IN');
    const customerName = shippingAddress?.full_name || shippingAddress?.name || customer?.full_name || 'Customer';

    const itemsList = (order.order_items || [])
      .map((it: any) => {
        const v = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants;
        const prodName = it.custom_name || v?.products?.product_name || it.product_name || 'Eyewear';
        const price = Number(it.unit_price || it.price || 0).toLocaleString('en-IN');
        return `<li><strong>${prodName}</strong> (Qty: ${it.quantity}) - ₹${price}</li>`;
      })
      .join('');

    // 1. Email to Customer
    if (recipientEmail) {
      await resend.emails.send({
        from: 'SecondEye Opticals <orders@secondeye.in>',
        to: recipientEmail,
        subject: `Order Confirmed: #${orderNumber} - SecondEye Opticals`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
            <h2 style="color: #3B0B24;">Thank you for your order!</h2>
            <p>Hi ${customerName},</p>
            <p>Your order <strong>#${orderNumber}</strong> has been confirmed and sent to our optical lab for fitting and dispatch.</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <h3>Order Summary</h3>
            <ul>${itemsList}</ul>
            <p><strong>Total Paid:</strong> ₹${totalAmount}</p>
            <p><strong>Delivery Address:</strong><br />${shippingAddress?.address_line1 || shippingAddress?.street || ''}, ${shippingAddress?.city || ''} - ${shippingAddress?.pincode || shippingAddress?.zip_code || ''}</p>
            <a href="https://secondeye.in/orders/${orderNumber}" style="display: inline-block; padding: 12px 24px; background-color: #3B0B24; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 15px;">Track Order</a>
          </div>
        `,
      });
      console.log(`[Resend] Order confirmation email sent to ${recipientEmail} for order #${orderNumber}`);
    }

    // 2. Alert Email to Owner
    await resend.emails.send({
      from: 'SecondEye OMS Alert <alerts@secondeye.in>',
      to: 'secondeye.co@gmail.com',
      subject: `🚨 [NEW ORDER] #${orderNumber} - ₹${totalAmount}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px;">
          <h2 style="color: #3B0B24;">New Customer Order Placed</h2>
          <p><strong>Order Number:</strong> #${orderNumber}</p>
          <p><strong>Customer:</strong> ${customerName} (${shippingAddress?.phone || customer?.phone || 'N/A'})</p>
          <p><strong>Amount:</strong> ₹${totalAmount} (${(order.payment_method || 'ONLINE').toUpperCase()})</p>
          <ul>${itemsList}</ul>
          <p><strong>Destination:</strong> ${shippingAddress?.city || ''}, ${shippingAddress?.state || ''} - ${shippingAddress?.pincode || ''}</p>
          <a href="https://admin.secondeye.in/orders" style="display: inline-block; padding: 10px 20px; background-color: #3B0B24; color: #fff; text-decoration: none; border-radius: 6px; font-weight: bold;">Open OMS Admin</a>
        </div>
      `,
    });
    console.log(`[Resend] Owner alert email sent to secondeye.co@gmail.com for order #${orderNumber}`);
  } catch (err: any) {
    console.error('[Resend Error] Failed to send order emails:', err.message);
  }
}
