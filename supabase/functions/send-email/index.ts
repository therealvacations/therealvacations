import { createClient } from 'npm:@supabase/supabase-js@2'

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] ?? character))
}

function money(value: unknown, currency = 'usd') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: currency.toUpperCase(),
  }).format(Number(value ?? 0) / 100)
}

function emailShell(heading: string, content: string, siteUrl: string) {
  return `<!doctype html><html><body style="margin:0;background:#f4f1f7;font-family:Arial,sans-serif;color:#30243e"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:32px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:auto;background:#fff;border-radius:16px"><tr><td style="background:#1a0533;color:#fff;padding:24px 30px;border-radius:16px 16px 0 0"><img src="${siteUrl}/newtrv180x180no%20bckgrd%20logo%20favi.jpg" width="180" alt="The Real Vacations" style="display:block;max-width:100%;height:auto"><strong style="display:block;font-size:18px;margin-top:12px">The Real Vacations</strong></td></tr><tr><td style="padding:30px"><h1 style="font-size:24px;color:#1a0533;margin:0 0 18px">${escapeHtml(heading)}</h1>${content}<p style="margin-top:28px"><a href="${siteUrl}/my-trips" style="background:#7c3aed;color:#fff;text-decoration:none;padding:12px 20px;border-radius:24px;font-weight:bold">Open My TRV Trips</a></p><p style="color:#777;font-size:12px;margin-top:28px">Questions? Reply to this email or contact The Real Vacations.<br><a href="${siteUrl}/terms-of-service">Booking and refund terms</a> · <a href="${siteUrl}/privacy-policy">Privacy policy</a></p></td></tr></table></td></tr></table></body></html>`
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') ?? 'kc@therealvacations.com'
  const fromName = Deno.env.get('RESEND_FROM_NAME') ?? 'The Real Vacations'
  const replyTo = Deno.env.get('TRV_CONTACT_EMAIL') ?? fromEmail
  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') ?? 'https://therealvacations.com').replace(/\/$/, '')
  const bearer = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const apiKey = request.headers.get('apikey') ?? ''
  if (!supabaseUrl || !serviceRoleKey || !resendKey) {
    return jsonResponse({ error: 'Server configuration error' }, 500)
  }

  let authorized = Boolean(bearer && bearer === serviceRoleKey)
  if (!authorized && apiKey) {
    const caller = createClient(supabaseUrl, apiKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { error: adminCheckError } = await caller.auth.admin.listUsers({ page: 1, perPage: 1 })
    authorized = !adminCheckError
  }
  if (!authorized) return jsonResponse({ error: 'Forbidden' }, 403)

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return jsonResponse({ error: 'Invalid JSON' }, 400) }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const requestedType = String(body.template_type ?? '')
  if (['quote_ready', 'request_payment_ready', 'group_invitation', 'group_deposit_invitation', 'payment_reminder'].includes(requestedType)) return jsonResponse({ error: 'Legacy TRV booking workflow retired' }, 410)
  const sourceEventId = String(body.event_id ?? '')
  if (!sourceEventId) return jsonResponse({ error: 'Event ID is required' }, 422)

  let templateType = requestedType
  let recipient = ''
  let subject = ''
  let html = ''
  let relatedTable = ''
  let relatedId = ''

  if (requestedType === 'request_received') {
    const submissionId = String(body.tally_submission_id ?? '')
    const { data: travelRequest } = await admin.from('travel_requests')
      .select('request_id,requester_email,primary_first_name,destination')
      .eq('tally_submission_id', submissionId).maybeSingle()
    if (!travelRequest) return jsonResponse({ error: 'Travel request not found' }, 404)
    recipient = travelRequest.requester_email
    subject = 'Your TRV travel inquiry was received'
    relatedTable = 'travel_requests'; relatedId = travelRequest.request_id
    html = emailShell('Your travel inquiry was received', `<p>Hi ${escapeHtml(travelRequest.primary_first_name || 'Traveler')},</p><p>TRV received your travel inquiry${travelRequest.destination ? ` for <strong>${escapeHtml(travelRequest.destination)}</strong>` : ''}. We will follow up using your contact details.</p><p>This is not a reservation or payment authorization. All trip bookings, deposits and payments are handled through SquadTrip.</p><p><a href="${siteUrl}/trips">Browse trip listings</a></p>`, siteUrl)
  } else if (requestedType === 'request_confirmed') {
    const requestId = String(body.request_id ?? '')
    const fulfillmentId = String(body.fulfillment_id ?? '')
    const { data: travelRequest } = await admin.from('travel_requests')
      .select('request_id,requester_email,primary_first_name,destination')
      .eq('request_id', requestId).maybeSingle()
    const { data: fulfillment } = await admin.from('travel_request_fulfillments')
      .select('fulfillment_id,supplier_name,total_amount,currency,confirmation_details,status')
      .eq('fulfillment_id', fulfillmentId).eq('request_id', requestId).maybeSingle()
    if (!travelRequest || !fulfillment || fulfillment.status !== 'paid') return jsonResponse({ error: 'Paid confirmed request not found' }, 404)

    recipient = travelRequest.requester_email
    subject = 'Your TRV reservation is confirmed'
    relatedTable = 'travel_request_fulfillments'; relatedId = fulfillment.fulfillment_id
    html = emailShell('Your reservation is confirmed', `<p>Hi ${escapeHtml(travelRequest.primary_first_name || 'Traveler')},</p><p>Your payment of <strong>${money(fulfillment.total_amount, fulfillment.currency)}</strong> has been received and your confirmed travel arrangements are now recorded with The Real Vacations.</p><p><strong>Confirmed travel:</strong> ${escapeHtml(fulfillment.supplier_name || 'Travel arrangements')}</p>${fulfillment.confirmation_details ? `<p><strong>Confirmation details:</strong><br>${escapeHtml(fulfillment.confirmation_details).replace(/\\n/g,'<br>')}</p>` : ''}<p>Keep this email with your travel documents. Your trip details will also remain available through your TRV account.</p>`, siteUrl)
  } else if (requestedType === 'vip_welcome') {
    const userId = String(body.user_id ?? '')
    const { data: membership } = await admin.from('vip_memberships')
      .select('user_id,status,billing_plan,welcome_gift_status')
      .eq('user_id', userId).maybeSingle()
    if (!membership || !['active','trialing'].includes(membership.status)) return jsonResponse({ error: 'VIP membership not found' }, 404)
    const { data: authUser } = await admin.auth.admin.getUserById(userId)
    if (!authUser.user?.email) return jsonResponse({ error: 'VIP member email not found' }, 404)
    recipient = authUser.user.email
    subject = 'Welcome to TRV VIP'
    relatedTable = 'vip_memberships'; relatedId = membership.user_id
    const firstName = authUser.user.user_metadata?.first_name || 'Traveler'
    const planLabel = membership.billing_plan === 'annual' ? '$129.99/year' : membership.billing_plan === 'monthly' ? '$15.99/month' : 'VIP membership'
    html = emailShell('Welcome to TRV VIP', `<p>Hi ${escapeHtml(firstName)},</p><p>Your TRV VIP membership is active.</p><p><strong>Plan:</strong> ${escapeHtml(planLabel)}</p><p>You now have access to private travel offers, member-only perks, and VIP opportunities inside your TRV account.</p><p>As a new paid VIP member, you also receive a TRV welcome travel/lifestyle item. Your item may be a T-shirt, hat, cup/tumbler, or another nice TRV-branded item. The exact item varies.</p><p><a href="${siteUrl}/vip" style="color:#7c3aed;font-weight:bold">Open TRV VIP and add your welcome-item delivery details →</a></p>`, siteUrl)
  } else if (requestedType === 'custom_quote_payment') {
    const paymentId = String(body.payment_id ?? '')
    const { data: payment } = await admin.from('custom_booking_payments')
      .select('payment_id,amount,kind,status,paid_at,custom_bookings!inner(custom_booking_id,user_id,status,currency,total_amount,amount_paid,balance_due,travel_quotes!inner(title),travel_quote_options!inner(name))')
      .eq('payment_id', paymentId).maybeSingle()
    if (!payment || payment.status !== 'succeeded') return jsonResponse({ error: 'Successful custom quote payment not found' }, 404)

    const booking = payment.custom_bookings
    const { data: authUser } = await admin.auth.admin.getUserById(booking.user_id)
    if (!authUser.user?.email) return jsonResponse({ error: 'Traveler email not found' }, 404)

    recipient = authUser.user.email
    relatedTable = 'custom_booking_payments'; relatedId = payment.payment_id
    const firstName = authUser.user.user_metadata?.first_name || 'Traveler'
    const tripTitle = booking.travel_quotes?.title || 'Your TRV custom trip'
    const optionName = booking.travel_quote_options?.name || ''
    const isPaidInFull = Number(booking.balance_due || 0) <= 0
    templateType = isPaidInFull ? 'custom_booking_confirmation' : 'custom_payment_receipt'
    subject = isPaidInFull ? `Payment received: ${tripTitle}` : `Deposit received: ${tripTitle}`
    html = emailShell(
      isPaidInFull ? 'Your TRV booking payment is complete' : 'Your TRV deposit was received',
      `<p>Hi ${escapeHtml(firstName)},</p><p>We received <strong>${money(payment.amount, booking.currency)}</strong> for <strong>${escapeHtml(tripTitle)}</strong>${optionName ? ` — ${escapeHtml(optionName)}` : ''}.</p><p><strong>Total:</strong> ${money(booking.total_amount, booking.currency)}<br><strong>Paid:</strong> ${money(booking.amount_paid, booking.currency)}<br><strong>Remaining balance:</strong> ${money(booking.balance_due, booking.currency)}</p><p>${isPaidInFull ? 'Your TRV account now shows this custom booking as paid in full.' : 'Your TRV account now shows this payment and the remaining balance. You can return to My TRV Trips anytime to continue payment.'}</p>`,
      siteUrl
    )
  } else if (requestedType === 'payment_update' || requestedType === 'payment_reminder') {
    const paymentId = String(body.payment_id ?? '')
    const { data: payment } = await admin.from('booking_payments')
      .select('payment_id,scheduled_amount,scheduled_for,paid_amount,status,kind,currency,bookings!inner(booking_id,user_id,total_amount,amount_paid,balance_due,trips!inner(title,dates_start))')
      .eq('payment_id', paymentId).maybeSingle()
    if (!payment) return jsonResponse({ error: 'Payment not found' }, 404)
    const { data: authUser } = await admin.auth.admin.getUserById(payment.bookings.user_id)
    if (!authUser.user?.email) return jsonResponse({ error: 'Traveler email not found' }, 404)
    recipient = authUser.user.email
    relatedTable = 'booking_payments'; relatedId = payment.payment_id
    const firstName = authUser.user.user_metadata?.first_name || 'Traveler'
    const tripTitle = payment.bookings.trips.title
    if (requestedType === 'payment_reminder') {
      templateType = 'payment_reminder'
      subject = `Payment reminder for ${tripTitle}`
      html = emailShell('A trip payment is coming due', `<p>Hi ${escapeHtml(firstName)},</p><p>Your <strong>${money(payment.scheduled_amount, payment.currency)}</strong> payment for ${escapeHtml(tripTitle)} is due ${escapeHtml(payment.scheduled_for)}.</p><p>Remaining balance: <strong>${money(payment.bookings.balance_due, payment.currency)}</strong>.</p>`, siteUrl)
    } else if (payment.status === 'succeeded') {
      templateType = ['deposit', 'pay_in_full'].includes(payment.kind) ? 'booking_confirmation' : 'payment_receipt'
      subject = templateType === 'booking_confirmation' ? `Booking confirmed: ${tripTitle}` : `Payment received: ${tripTitle}`
      html = emailShell(templateType === 'booking_confirmation' ? 'Your booking is confirmed' : 'Your payment was received', `<p>Hi ${escapeHtml(firstName)},</p><p>We received <strong>${money(payment.paid_amount, payment.currency)}</strong> for ${escapeHtml(tripTitle)}.</p><p>Total paid: <strong>${money(payment.bookings.amount_paid, payment.currency)}</strong><br>Balance remaining: <strong>${money(payment.bookings.balance_due, payment.currency)}</strong></p>`, siteUrl)
    } else if (payment.status === 'refunded') {
      templateType = 'payment_refunded'
      subject = `Refund processed: ${tripTitle}`
      html = emailShell('Your refund was recorded', `<p>Hi ${escapeHtml(firstName)},</p><p>We recorded a refund for your ${money(payment.scheduled_amount, payment.currency)} payment for ${escapeHtml(tripTitle)}.</p><p>Current remaining balance: <strong>${money(payment.bookings.balance_due, payment.currency)}</strong>.</p>`, siteUrl)
    } else {
      templateType = 'payment_failed'
      subject = `Payment needs attention: ${tripTitle}`
      html = emailShell('Your payment needs attention', `<p>Hi ${escapeHtml(firstName)},</p><p>Your ${money(payment.scheduled_amount, payment.currency)} payment for ${escapeHtml(tripTitle)} was not completed. No successful payment was recorded. Please return to My TRV Trips to try again.</p>`, siteUrl)
    }
  } else {
    return jsonResponse({ error: 'Unsupported email template' }, 422)
  }

  const idempotencyKey = `${templateType}:${sourceEventId}:${relatedId}`
  const { data: deliveryId, error: claimError } = await admin.rpc('claim_email_delivery', {
    p_idempotency_key: idempotencyKey,
    p_template_type: templateType,
    p_recipient_email: recipient,
    p_subject: subject,
    p_related_table: relatedTable,
    p_related_id: relatedId,
  })
  if (claimError) return jsonResponse({ error: 'Unable to claim email delivery' }, 500)
  if (!deliveryId) return jsonResponse({ delivered: true, duplicate: true })

  const sendResponse = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${resendKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      to: [recipient],
      from: `${fromName} <${fromEmail}>`,
      reply_to: replyTo || undefined,
      subject,
      html,
      tags: [{ name: 'category', value: 'trv-transactional' }, { name: 'template', value: templateType.replace(/_/g, '-') }],
    }),
  })

  const providerData = await sendResponse.json().catch(() => ({})) as { id?: string }
  if (!sendResponse.ok) {
    await admin.from('email_deliveries').update({
      status: 'failed', last_error: `resend_http_${sendResponse.status}`,
    }).eq('delivery_id', deliveryId)
    return jsonResponse({ error: 'Email provider rejected the message' }, 502)
  }

  await admin.from('email_deliveries').update({
    status: 'sent',
    provider_message_id: providerData.id ?? null,
    sent_at: new Date().toISOString(),
    last_error: null,
  }).eq('delivery_id', deliveryId)
  return jsonResponse({ delivered: true })
})
