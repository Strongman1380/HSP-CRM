const DEFAULT_ALLOWED_ORIGINS = [
  "https://crm.hinrichsspecialtyservices.com",
  "https://hsp-crm.web.app",
  "https://henrichsspecialtyservices.web.app",
  "https://hinrichsspecialtyservices.com",
  "https://www.hinrichsspecialtyservices.com",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
  "http://localhost:5173",
];

function getAllowedOrigin(origin) {
  const allowedOrigins = (process.env.ALLOWED_ORIGIN || DEFAULT_ALLOWED_ORIGINS.join(","))
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!origin) return allowedOrigins[0];
  if (allowedOrigins.includes(origin)) return origin;
  return null;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  const allowedOrigin = getAllowedOrigin(origin);

  res.setHeader("Access-Control-Allow-Origin", allowedOrigin || DEFAULT_ALLOWED_ORIGINS[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  return Boolean(allowedOrigin);
}

function requireString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function firestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (typeof value === "object") {
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value).map(([key, nestedValue]) => [key, firestoreValue(nestedValue)]),
        ),
      },
    };
  }
  return { stringValue: String(value) };
}

function toFirestoreFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, firestoreValue(value)]));
}

async function createFirestoreDocument(collectionName, data) {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  const apiKey = process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY;

  if (!projectId || !apiKey) {
    throw new Error("Firebase project ID or API key is not configured");
  }

  const url = new URL(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}`,
  );
  url.searchParams.set("key", apiKey);

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Firestore write failed for ${collectionName}`);
  }

  return response.json();
}

module.exports = async (req, res) => {
  const corsAllowed = setCors(req, res);

  if (req.method === "OPTIONS") return res.status(200).end();
  if (!corsAllowed) return res.status(403).json({ error: "Origin not allowed" });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { firstName, lastName, email, phone, interest, message, metadata = {} } = req.body || {};

    const cleanFirstName = requireString(firstName);
    const cleanLastName = requireString(lastName);
    const cleanEmail = requireString(email).toLowerCase();
    const cleanPhone = requireString(phone);
    const cleanInterest = requireString(interest) || "General Inquiry";
    const cleanMessage = requireString(message) || "Submitted via website";
    const now = new Date();

    if (!cleanFirstName || (!cleanEmail && !cleanPhone)) {
      return res.status(400).json({
        error: "First name and at least one contact method (email/phone) are required.",
      });
    }

    const contact = {
      firstName: cleanFirstName,
      lastName: cleanLastName,
      email: cleanEmail,
      phone: cleanPhone,
      company: requireString(metadata.company) || "Website Lead",
      status: "lead",
      interest: cleanInterest,
      notes: cleanMessage,
      metadata: {
        ...metadata,
        source: requireString(metadata.source) || "website",
        page: requireString(metadata.page) || "",
      },
      createdAt: now,
      updatedAt: now,
    };

    const responseRecord = {
      surveyTitle: "Website Lead Inquiry",
      submittedAt: now,
      response: {
        firstName: cleanFirstName,
        lastName: cleanLastName,
        email: cleanEmail,
        phone: cleanPhone,
        interest: cleanInterest,
        message: cleanMessage,
        ...metadata,
      },
    };

    const contactDoc = await createFirestoreDocument("contacts", contact);
    await createFirestoreDocument("responses", responseRecord);

    return res.status(200).json({
      success: true,
      id: contactDoc.name?.split("/").pop(),
    });
  } catch (err) {
    console.error("[create-lead] Lead capture error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};
