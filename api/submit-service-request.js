import { createClient } from '@supabase/supabase-js';

function clean(value) {
  return String(value ?? '').trim();
}

function splitName(fullName) {
  const parts = clean(fullName).split(/\s+/).filter(Boolean);
  return {
    first: parts[0] || null,
    last: parts.length > 1 ? parts.slice(1).join(' ') : null,
  };
}

function normalizeBody(req) {
  const raw = req.body || {};
  const services = Array.isArray(raw.services_needed)
    ? raw.services_needed
    : raw.services_needed ? [raw.services_needed] : [];
  return { ...raw, services_needed: services };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).send('Method not allowed');
  }

  const supabaseUrl = (process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'https://lqdflvnkiskzmvvknmmh.supabase.co');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).send('Server configuration error');
  }

  try {
    const body = normalizeBody(req);
    const serviceType = clean(body.service_type) || 'website-service-request';

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let authenticatedUser = null;
    // An optional member token links an inquiry, never authorizes a payment.
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (token) {
      const { data: authData, error: authError } = await supabase.auth.getUser(token);
      if (authError || !authData?.user?.email) return res.status(401).json({ error: 'Your sign-in expired. Please sign in again.' });
      authenticatedUser = authData.user;
    }

    const submittedEmail = clean(body.email).toLowerCase();
    const email = authenticatedUser ? clean(authenticatedUser.email).toLowerCase() : submittedEmail;
    const fullName = clean(body.full_name);
    const { first, last } = splitName(fullName);
    const requestTypes = serviceType === 'travel-request' && body.services_needed.length
      ? body.services_needed.map((value) => clean(value)).filter(Boolean)
      : [serviceType];

    if (!email || !email.includes('@') || !fullName) {
      return res.status(422).json({ error: 'Name and email are required.' });
    }

    const submissionId = `website-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
    const serviceDetails = {
      flight: {
        origin: clean(body.flight_origin) || null,
        destination: clean(body.flight_destination) || null,
        depart_date: clean(body.flight_depart_date) || null,
        return_date: clean(body.flight_return_date) || null,
        preferred_times: clean(body.flight_times) || null,
        airline_preferences: clean(body.flight_airline) || null,
        cabin: clean(body.flight_cabin) || null,
        traveler_notes: clean(body.traveler_details) || null,
      },
      hotel: {
        destination: clean(body.hotel_destination) || null,
        check_in: clean(body.hotel_check_in) || null,
        check_out: clean(body.hotel_check_out) || null,
        rooms_or_suites: clean(body.hotel_rooms) || null,
        preferences: clean(body.hotel_preferences) || null,
      },
      rental_car: {
        pickup_location: clean(body.car_pickup_location) || null,
        return_location: clean(body.car_return_location) || null,
        pickup_date: clean(body.car_pickup_date) || null,
        pickup_time: clean(body.car_pickup_time) || null,
        return_date: clean(body.car_return_date) || null,
        return_time: clean(body.car_return_time) || null,
        vehicle_type: clean(body.car_type) || null,
      },
      cruise: {
        destination: clean(body.cruise_destination) || null,
        dates: clean(body.cruise_dates) || null,
        departure_port: clean(body.cruise_port) || null,
        cabins: clean(body.cruise_cabins) || null,
        cabin_type: clean(body.cruise_cabin_type) || null,
        preferences: clean(body.cruise_preferences) || null,
      },
      tickets: {
        attraction: clean(body.ticket_attraction) || null,
        dates: clean(body.ticket_dates) || null,
        quantity: clean(body.ticket_quantity) || null,
        details: clean(body.ticket_details) || null,
      },
      custom_trip: {
        destination: clean(body.custom_destination) || clean(body.destination) || null,
        dates: clean(body.custom_dates) || clean(body.preferred_dates) || null,
        trip_type: clean(body.custom_trip_type) || null,
        lodging_type: clean(body.custom_lodging_type) || clean(body.lodging_type) || null,
        hotel_rooms_or_suites: clean(body.custom_hotel_rooms) || clean(body.custom_hotel_rooms_either) || clean(body.hotel_rooms_or_suites) || clean(body.hotel_rooms_or_suites_either) || null,
        bedrooms: clean(body.custom_bedrooms) || clean(body.custom_bedrooms_either) || clean(body.lodging_bedrooms) || clean(body.lodging_bedrooms_either) || null,
        bathrooms: clean(body.custom_bathrooms) || clean(body.custom_bathrooms_either) || clean(body.lodging_bathrooms) || clean(body.lodging_bathrooms_either) || null,
        lodging_preferences: clean(body.custom_lodging_preferences) || clean(body.lodging_preferences) || null,
      },
      lodging: {
        type: clean(body.lodging_type) || null,
        hotel_rooms_or_suites: clean(body.hotel_rooms_or_suites) || clean(body.hotel_rooms_or_suites_either) || null,
        bedrooms: clean(body.lodging_bedrooms) || clean(body.lodging_bedrooms_either) || null,
        bathrooms: clean(body.lodging_bathrooms) || clean(body.lodging_bathrooms_either) || null,
        preferences: clean(body.lodging_preferences) || null,
      },
    };

    const answers = {
      source: 'therealvacations.com',
      service_type: serviceType,
      full_name: fullName,
      email,
      phone: clean(body.phone) || null,
      destination: clean(body.destination) || null,
      preferred_dates: clean(body.preferred_dates) || null,
      group_size: clean(body.group_size) || null,
      trip_type: clean(body.trip_type) || null,
      budget_range: clean(body.budget_range) || null,
      urgency: clean(body.urgency) || null,
      expedited_request: /within-72-hours|within-5-days/i.test(clean(body.urgency)),
      preferences: clean(body.preferences) || null,
      group_details: clean(body.group_details) || null,
      traveler_details: clean(body.traveler_details) || null,
      company_name: clean(body.company_name) || null,
      artist_or_group: clean(body.artist_or_group) || null,
      services_needed: body.services_needed,
      service_details: serviceDetails,
    };

    const groupSizeMatch = clean(body.group_size).match(/\d+/);
    const travelerCount = groupSizeMatch ? Number(groupSizeMatch[0]) : null;

    const { data: inserted, error } = await supabase.from('travel_requests').insert({
      tally_event_id: submissionId,
      tally_submission_id: submissionId,
      tally_form_id: 'website-service-form',
      user_id: authenticatedUser?.id || null,
      requester_email: email,
      requester_phone: clean(body.phone) || null,
      primary_first_name: first,
      primary_last_name: last,
      request_types: requestTypes,
      destination: clean(body.destination) || null,
      traveler_count: travelerCount,
      urgency: clean(body.urgency) || null,
      is_group_request: travelerCount ? travelerCount > 1 : false,
      service_fee_status: 'not_answered',
      status: 'received',
      answers,
      submitted_at: new Date().toISOString(),
    }).select('request_id').single();

    if (error || !inserted?.request_id) {
      console.error('Service request insert failed', error);
      return res.status(500).json({ error: 'Unable to save request.' });
    }

    if (authenticatedUser?.id) {
      const selectedServices=(body.services_needed||[]).map((value)=>clean(value)).filter(Boolean);
      const note=[
        'Traveler submitted a new TRV travel request.',
        selectedServices.length ? 'Services: '+selectedServices.join(', ')+'.' : null,
        clean(body.destination) ? 'Destination: '+clean(body.destination)+'.' : null,
        clean(body.preferred_dates) ? 'Dates: '+clean(body.preferred_dates)+'.' : null,
        clean(body.urgency) ? 'Urgency: '+clean(body.urgency)+'.' : null
      ].filter(Boolean).join(' ');
      await supabase.from('admin_client_history').insert({
        user_id:authenticatedUser.id,
        request_id:inserted.request_id,
        quote_id:null,
        entry_type:'client_request',
        note,
        metadata:{source:'request_travel',services:selectedServices,urgency:clean(body.urgency)||null},
        occurred_at:new Date().toISOString(),
        created_by:null,
        actor_type:'client',
        actor_user_id:authenticatedUser.id,
        actor_label:fullName||'Traveler'
      });
    }

    try {
      await fetch(`${supabaseUrl}/functions/v1/send-email`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          template_type: 'request_received',
          tally_submission_id: submissionId,
          secured_request: false,
          event_id: submissionId,
        }),
      });
    } catch (emailError) {
      console.error('Confirmation email failed', emailError);
    }

    if (clean(body.response_mode).toLowerCase() === 'json' ||
        String(req.headers.accept || '').includes('application/json')) {
      return res.status(200).json({
        ok: true,
        request_id: inserted.request_id,
        redirect: '/request-received?mode=inquiry',
      });
    }

    res.writeHead(303, { Location: '/request-received?mode=inquiry' });
    return res.end();
  } catch (error) {
    console.error('Service request handler failed', error);
    return res.status(500).json({ error: 'Unable to submit request.' });
  }
}
