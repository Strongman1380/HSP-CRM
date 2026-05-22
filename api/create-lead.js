import { db } from '../src/firebase.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

/**
 * Severless API for CRM Lead Capture
 * Used by external chatbots to submit leads into the HSS CRM.
 */
module.exports = async (req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { firstName, lastName, email, phone, interest, message, metadata } = req.body || {};

    if (!firstName || (!email && !phone)) {
      return res.status(400).json({ error: 'First name and at least one contact method (email/phone) are required.' });
    }

    // 1. Save to Contacts collection
    const contactRef = await addDoc(collection(db, 'contacts'), {
      firstName: firstName.trim(),
      lastName: (lastName || '').trim(),
      email: (email || '').trim().toLowerCase(),
      phone: (phone || '').trim(),
      company: metadata?.company || 'Web Chatbot',
      status: 'lead',
      interest: interest || 'General Inquiry',
      notes: message || 'Submitted via chatbot',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Also log a Survey Response to trigger CRM dashboard notifications
    await addDoc(collection(db, 'responses'), {
      surveyTitle: 'Chatbot Lead Inquiry',
      submittedAt: serverTimestamp(),
      response: {
        firstName,
        lastName,
        email,
        phone,
        interest,
        message,
        ...metadata
      }
    });

    // 3. Trigger notification if needed (optional)
    // could call Notify here

    return res.status(200).json({ success: true, id: contactRef.id });

  } catch (err) {
    console.error('Lead Capture Error:', err);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
};
