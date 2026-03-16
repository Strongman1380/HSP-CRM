const { google } = require('googleapis');

function getAuth() {
  return new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

async function getSheets() {
  const auth = getAuth();
  return google.sheets({ version: 'v4', auth });
}

async function ensureSheetTab(sheets, surveyId, headers) {
  const spreadsheet = await sheets.spreadsheets.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
  });

  const exists = spreadsheet.data.sheets.some(
    (s) => s.properties.title === surveyId
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      requestBody: {
        requests: [{ addSheet: { properties: { title: surveyId } } }],
      },
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `${surveyId}!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: [headers] },
    });
  }
}

async function appendResponse(surveyId, headers, responseData) {
  const sheets = await getSheets();
  await ensureSheetTab(sheets, surveyId, headers);

  const row = headers.map((h) => {
    const val = responseData[h];
    return Array.isArray(val) ? val.join(', ') : String(val ?? '');
  });

  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: `${surveyId}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [row] },
  });
}

async function getResponses(surveyId, headers) {
  const sheets = await getSheets();
  await ensureSheetTab(sheets, surveyId, headers);

  const result = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: `${surveyId}!A1:ZZ`,
  });

  const rows = result.data.values || [];
  if (rows.length <= 1) return [];

  const headerRow = rows[0];
  return rows.slice(1).map((row) => {
    const obj = {};
    headerRow.forEach((h, i) => {
      obj[h] = row[i] || '';
    });
    return obj;
  });
}

module.exports = { appendResponse, getResponses };
