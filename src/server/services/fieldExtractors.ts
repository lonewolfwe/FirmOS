import type {
  OcrBankTransaction,
  OcrDocumentType,
  OcrExtractedField,
} from '../../types/ocr.ts';
import {
  maskAadhaarNumber,
  maskBankAccountNumber,
  maskPanNumber,
} from '../utils/ocrMasking.ts';

export interface ExtractionOutput {
  fields: OcrExtractedField[];
  transactions: OcrBankTransaction[];
  overallConfidence: number; // 0-100
}

function makeField(
  key: string,
  label: string,
  value: string | null,
  baseConfidence: number,
  ocrAvgConfidence: number,
  options?: {
    sensitive?: boolean;
    permanentlyMasked?: boolean;
    maskedValue?: string | null;
  }
): OcrExtractedField {
  const cleaned = value ? value.replace(/\s+/g, ' ').trim() : null;
  const finalValue = cleaned && cleaned.length > 0 ? cleaned.slice(0, 240) : null;
  // Blend extraction match strength with real OCR engine confidence.
  const blended =
    finalValue === null
      ? 0
      : Math.round(
          Math.max(15, Math.min(99, baseConfidence * 0.65 + (ocrAvgConfidence || 75) * 0.35))
        );
  return {
    key,
    label,
    value: finalValue,
    originalOcrValue: finalValue,
    confidence: blended,
    sensitive: Boolean(options?.sensitive),
    permanentlyMasked: Boolean(options?.permanentlyMasked),
    maskedValue: options?.maskedValue ?? null,
    editedBy: null,
    editedByName: null,
    editedAt: null,
  };
}

function matchFirst(text: string, patterns: RegExp[], group = 1): string | null {
  for (const regex of patterns) {
    const m = regex.exec(text);
    const candidate = m?.[group]?.trim();
    if (candidate) return candidate;
  }
  return null;
}

function cleanAmount(raw: string | null): string | null {
  if (!raw) return null;
  const m = /(?:\u20B9|Rs\.?|INR)?\s*(-?\d[\d,]*(?:\.\d{1,2})?)/i.exec(raw);
  return m?.[1]?.trim() ?? null;
}

function parseBankTransactions(text: string): OcrBankTransaction[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const txns: OcrBankTransaction[] = [];
  const datePrefix = /^(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3}\s+\d{2,4})\s+(.+)$/;

  for (const line of lines) {
    if (txns.length >= 40) break;
    const m = datePrefix.exec(line);
    if (!m) continue;
    const date = m[1].trim();
    const rest = m[2].trim();

    // Find trailing monetary tokens (amounts with commas or decimals).
    const amounts = Array.from(rest.matchAll(/(?:\u20B9|Rs\.?)?\s*(-?\d{1,3}(?:,\d{2,3})*(?:\.\d{2})|-?\d+\.\d{2})/g));
    if (amounts.length === 0) continue;

    const firstAmtIdx = amounts[0].index ?? rest.length;
    const desc = rest.slice(0, firstAmtIdx).trim().slice(0, 140) || null;
    const vals = amounts.map((a) => a[1].trim());

    let debit: string | null = null;
    let credit: string | null = null;
    let balance: string | null = null;

    if (vals.length >= 3) {
      debit = vals[vals.length - 3];
      credit = vals[vals.length - 2];
      balance = vals[vals.length - 1];
    } else if (vals.length === 2) {
      const lower = rest.toLowerCase();
      if (/\b(?:cr|credit|deposit|neft\s*in|received)\b/.test(lower)) {
        credit = vals[0];
      } else {
        debit = vals[0];
      }
      balance = vals[1];
    } else {
      const lower = rest.toLowerCase();
      if (/\b(?:cr|credit|deposit)\b/.test(lower)) credit = vals[0];
      else debit = vals[0];
    }

    txns.push({ date, description: desc, debit, credit, balance });
  }

  return txns;
}

/**
 * Extracts structured fields for the classified document type.
 * Strictly returns null for missing/unreadable values — never fabricates data.
 */
export function extractStructuredFields(
  documentType: OcrDocumentType,
  text: string,
  ocrAvgConfidence: number
): ExtractionOutput {
  const safeText = text || '';
  let fields: OcrExtractedField[] = [];
  let transactions: OcrBankTransaction[] = [];

  switch (documentType) {
    case 'PAN Card': {
      const pan = matchFirst(safeText, [
        /\b([A-Z]{5}\d{4}[A-Z])\b/,
      ]);
      const name = matchFirst(safeText, [
        /(?:^|\n)\s*Name\s*[:\-]?\s*([A-Z][A-Za-z .]{2,60})(?:\n|$)/i,
        /Permanent\s+Account\s+Number[^\n]*\n[^\n]*\n\s*([A-Z][A-Z .]{3,50})\s*\n/i,
      ]);
      const dob = matchFirst(safeText, [
        /(?:Date\s+of\s+Birth|DOB)\s*[:\-]?\s*(\d{2}[\/\-]\d{2}[\/\-]\d{4})/i,
        /\b(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/,
      ]);

      fields = [
        makeField('panNumber', 'PAN Number', pan, pan ? 92 : 0, ocrAvgConfidence, {
          sensitive: true,
          maskedValue: maskPanNumber(pan),
        }),
        makeField('name', 'Name', name, name ? 78 : 0, ocrAvgConfidence),
        makeField('dateOfBirth', 'Date of Birth', dob, dob ? 84 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Aadhaar Card': {
      const rawAadhaar = matchFirst(safeText, [
        /(XXXX-XXXX-\d{4})/,
        /\b([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})\b/,
      ]);
      const masked = maskAadhaarNumber(rawAadhaar);
      const name = matchFirst(safeText, [
        /(?:^|\n)\s*Name\s*[:\-]?\s*([A-Za-z][A-Za-z .]{2,60})(?:\n|$)/i,
        /Government\s+of\s+India\s*\n+\s*([A-Za-z][A-Za-z .]{3,50})\s*\n/i,
      ]);
      const dob = matchFirst(safeText, [
        /(?:DOB|Date\s+of\s+Birth|Year\s+of\s+Birth)\s*[:\-]?\s*(\d{2}[\/\-]\d{2}[\/\-]\d{4}|\d{4})/i,
      ]);
      const gender = matchFirst(safeText, [/\b(MALE|FEMALE|TRANSGENDER)\b/i]);

      fields = [
        // Never expose full Aadhaar numbers — permanently masked.
        makeField('aadhaarNumberMasked', 'Aadhaar Number (Masked)', masked, masked ? 88 : 0, ocrAvgConfidence, {
          sensitive: true,
          permanentlyMasked: true,
          maskedValue: masked,
        }),
        makeField('name', 'Name', name, name ? 74 : 0, ocrAvgConfidence),
        makeField('dateOfBirth', 'Date / Year of Birth', dob, dob ? 80 : 0, ocrAvgConfidence),
        makeField('gender', 'Gender', gender ? gender.toUpperCase() : null, gender ? 85 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Sales Invoice':
    case 'Purchase Invoice': {
      const invoiceNumber = matchFirst(safeText, [
        /Invoice\s*(?:No\.?|Number|#)\s*[:\-]?\s*([A-Z0-9\/\-_]{2,40})/i,
        /Bill\s*(?:No\.?|Number)\s*[:\-]?\s*([A-Z0-9\/\-_]{2,40})/i,
      ]);
      const invoiceDate = matchFirst(safeText, [
        /Invoice\s*Date\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2})/i,
        /(?:^|\n)\s*Date\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/i,
      ]);
      const supplierName = matchFirst(safeText, [
        /(?:Supplier|Vendor|Seller|From)\s*(?:Name)?\s*[:\-]?\s*([^\n]{2,100})/i,
      ]);
      const customerName = matchFirst(safeText, [
        /(?:Customer|Buyer|Bill\s+To|Recipient)\s*(?:Name)?\s*[:\-]?\s*([^\n]{2,100})/i,
      ]);
      const gstin = matchFirst(safeText, [
        /\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/,
      ]);
      const taxableAmount = cleanAmount(
        matchFirst(safeText, [
          /Taxable\s*(?:Amount|Value)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
          /Sub\s*Total\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const cgst = cleanAmount(
        matchFirst(safeText, [
          /CGST(?:\s*@?\s*\d+(?:\.\d+)?%?)?\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const sgst = cleanAmount(
        matchFirst(safeText, [
          /SGST(?:\s*@?\s*\d+(?:\.\d+)?%?)?\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const igst = cleanAmount(
        matchFirst(safeText, [
          /IGST(?:\s*@?\s*\d+(?:\.\d+)?%?)?\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const totalAmount = cleanAmount(
        matchFirst(safeText, [
          /(?:Grand\s*Total|Total\s*Invoice\s*Value|Total\s*Amount|Total)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );

      fields = [
        makeField('invoiceNumber', 'Invoice Number', invoiceNumber, invoiceNumber ? 88 : 0, ocrAvgConfidence),
        makeField('invoiceDate', 'Invoice Date', invoiceDate, invoiceDate ? 86 : 0, ocrAvgConfidence),
        makeField('supplierName', 'Supplier Name', supplierName, supplierName ? 72 : 0, ocrAvgConfidence),
        makeField('customerName', 'Customer Name', customerName, customerName ? 72 : 0, ocrAvgConfidence),
        makeField('gstin', 'GSTIN', gstin, gstin ? 94 : 0, ocrAvgConfidence),
        makeField('taxableAmount', 'Taxable Amount', taxableAmount, taxableAmount ? 82 : 0, ocrAvgConfidence),
        makeField('cgst', 'CGST', cgst, cgst ? 82 : 0, ocrAvgConfidence),
        makeField('sgst', 'SGST', sgst, sgst ? 82 : 0, ocrAvgConfidence),
        makeField('igst', 'IGST', igst, igst ? 82 : 0, ocrAvgConfidence),
        makeField('totalAmount', 'Total Amount', totalAmount, totalAmount ? 86 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Bank Statement': {
      const accountHolderName = matchFirst(safeText, [
        /Account\s+Holder(?:\s+Name)?\s*[:\-]?\s*([^\n]{2,100})/i,
        /Customer\s+Name\s*[:\-]?\s*([^\n]{2,100})/i,
      ]);
      const bankName = matchFirst(safeText, [
        /(?:^|\n)\s*([A-Za-z &]{3,50}\s+Bank(?:\s+Ltd\.?)?)\b/i,
        /\b(HDFC\s+Bank|ICICI\s+Bank|State\s+Bank\s+of\s+India|Axis\s+Bank|Kotak\s+Mahindra\s+Bank|Bank\s+of\s+Baroda|Punjab\s+National\s+Bank|IDFC\s+FIRST\s+Bank|Yes\s+Bank|IndusInd\s+Bank)\b/i,
      ]);
      const rawAccountNumber = matchFirst(safeText, [
        /Account\s*(?:No\.?|Number)\s*[:\-]?\s*([X\d\s]{6,22})/i,
      ]);
      const maskedAcct = maskBankAccountNumber(rawAccountNumber);
      const statementPeriod = matchFirst(safeText, [
        /(?:Statement\s+Period|Period|From)\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\s*(?:to|-)\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
        /Period\s*[:\-]?\s*([^\n]{4,60})/i,
      ]);
      const openingBalance = cleanAmount(
        matchFirst(safeText, [
          /Opening\s+Balance\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*-?[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const closingBalance = cleanAmount(
        matchFirst(safeText, [
          /Closing\s+Balance\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*-?[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );

      transactions = parseBankTransactions(safeText);

      fields = [
        makeField('accountHolderName', 'Account Holder Name', accountHolderName, accountHolderName ? 76 : 0, ocrAvgConfidence),
        makeField('bankName', 'Bank Name', bankName, bankName ? 84 : 0, ocrAvgConfidence),
        makeField('accountNumberMasked', 'Account Number (Masked)', maskedAcct, maskedAcct ? 86 : 0, ocrAvgConfidence, {
          sensitive: true,
          permanentlyMasked: true,
          maskedValue: maskedAcct,
        }),
        makeField('statementPeriod', 'Statement Period', statementPeriod, statementPeriod ? 82 : 0, ocrAvgConfidence),
        makeField('openingBalance', 'Opening Balance', openingBalance, openingBalance ? 84 : 0, ocrAvgConfidence),
        makeField('closingBalance', 'Closing Balance', closingBalance, closingBalance ? 84 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'GST Return': {
      const gstin = matchFirst(safeText, [
        /\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/,
      ]);
      const returnType = matchFirst(safeText, [
        /\b(GSTR[-\s]?(?:1|2A|2B|3B|4|9|9C))\b/i,
      ]);
      const financialPeriod = matchFirst(safeText, [
        /(?:Return\s+Period|Tax\s+Period|Financial\s+Period|Period)\s*[:\-]?\s*([^\n]{3,40})/i,
        /\b(FY\s*\d{4}-\d{2,4})\b/i,
      ]);
      const taxableTurnover = cleanAmount(
        matchFirst(safeText, [
          /(?:Taxable\s+(?:Turnover|Value)|Total\s+Taxable\s+Value)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const cgst = cleanAmount(matchFirst(safeText, [/CGST\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const sgst = cleanAmount(matchFirst(safeText, [/SGST\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const igst = cleanAmount(matchFirst(safeText, [/IGST\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const totalTax = cleanAmount(
        matchFirst(safeText, [
          /(?:Total\s+Tax(?:\s+Payable)?)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      const filingDate = matchFirst(safeText, [
        /(?:Date\s+of\s+Filing|Filing\s+Date)\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2})/i,
      ]);

      fields = [
        makeField('gstin', 'GSTIN', gstin, gstin ? 94 : 0, ocrAvgConfidence),
        makeField('returnType', 'Return Type', returnType ? returnType.toUpperCase() : null, returnType ? 92 : 0, ocrAvgConfidence),
        makeField('financialPeriod', 'Financial Period', financialPeriod, financialPeriod ? 82 : 0, ocrAvgConfidence),
        makeField('taxableTurnover', 'Taxable Turnover', taxableTurnover, taxableTurnover ? 82 : 0, ocrAvgConfidence),
        makeField('cgst', 'CGST', cgst, cgst ? 82 : 0, ocrAvgConfidence),
        makeField('sgst', 'SGST', sgst, sgst ? 82 : 0, ocrAvgConfidence),
        makeField('igst', 'IGST', igst, igst ? 82 : 0, ocrAvgConfidence),
        makeField('totalTax', 'Total Tax', totalTax, totalTax ? 82 : 0, ocrAvgConfidence),
        makeField('filingDate', 'Filing Date', filingDate, filingDate ? 85 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Form 16': {
      const employer = matchFirst(safeText, [/(?:Name\s+and\s+address\s+of\s+the\s+Employer|Employer)\s*[:\-]?\s*([^\n]{2,100})/i]);
      const pan = matchFirst(safeText, [/\b([A-Z]{5}\d{4}[A-Z])\b/]);
      const tan = matchFirst(safeText, [/\b([A-Z]{4}\d{5}[A-Z])\b/]);
      const ay = matchFirst(safeText, [/Assessment\s+Year\s*[:\-]?\s*(\d{4}-\d{2,4})/i]);
      const grossSalary = cleanAmount(matchFirst(safeText, [/Gross\s+Salary\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const tds = cleanAmount(matchFirst(safeText, [/(?:Tax\s+Deducted|Total\s+Tax\s+Deducted|TDS)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));

      fields = [
        makeField('employerName', 'Employer Name', employer, employer ? 74 : 0, ocrAvgConfidence),
        makeField('employeePan', 'PAN', pan, pan ? 90 : 0, ocrAvgConfidence, { sensitive: true, maskedValue: maskPanNumber(pan) }),
        makeField('deductorTan', 'Employer TAN', tan, tan ? 88 : 0, ocrAvgConfidence),
        makeField('assessmentYear', 'Assessment Year', ay, ay ? 88 : 0, ocrAvgConfidence),
        makeField('grossSalary', 'Gross Salary', grossSalary, grossSalary ? 80 : 0, ocrAvgConfidence),
        makeField('tdsDeducted', 'TDS Deducted', tds, tds ? 80 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Salary Statement': {
      const employeeName = matchFirst(safeText, [/Employee\s+Name\s*[:\-]?\s*([^\n]{2,80})/i]);
      const period = matchFirst(safeText, [/(?:Pay\s+Period|Month|For\s+the\s+month\s+of)\s*[:\-]?\s*([^\n]{3,40})/i]);
      const grossEarnings = cleanAmount(matchFirst(safeText, [/Gross\s+(?:Earnings|Salary|Pay)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const totalDeductions = cleanAmount(matchFirst(safeText, [/Total\s+Deductions?\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const netPay = cleanAmount(matchFirst(safeText, [/Net\s+(?:Pay|Salary|Amount)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));

      fields = [
        makeField('employeeName', 'Employee Name', employeeName, employeeName ? 76 : 0, ocrAvgConfidence),
        makeField('payPeriod', 'Pay Period', period, period ? 80 : 0, ocrAvgConfidence),
        makeField('grossEarnings', 'Gross Earnings', grossEarnings, grossEarnings ? 82 : 0, ocrAvgConfidence),
        makeField('totalDeductions', 'Total Deductions', totalDeductions, totalDeductions ? 80 : 0, ocrAvgConfidence),
        makeField('netPay', 'Net Pay', netPay, netPay ? 84 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Balance Sheet': {
      const period = matchFirst(safeText, [/As\s+at\s+([^\n]{4,40})/i]);
      const totalAssets = cleanAmount(matchFirst(safeText, [/Total\s+Assets\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const totalLiabilities = cleanAmount(matchFirst(safeText, [/Total\s+(?:Equity\s+and\s+)?Liabilities\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      fields = [
        makeField('asAtDate', 'As At Date', period, period ? 78 : 0, ocrAvgConfidence),
        makeField('totalAssets', 'Total Assets', totalAssets, totalAssets ? 82 : 0, ocrAvgConfidence),
        makeField('totalLiabilities', 'Total Equity & Liabilities', totalLiabilities, totalLiabilities ? 82 : 0, ocrAvgConfidence),
      ];
      break;
    }

    case 'Profit and Loss Statement': {
      const period = matchFirst(safeText, [/For\s+the\s+(?:year|period)\s+ended\s+([^\n]{4,40})/i]);
      const revenue = cleanAmount(matchFirst(safeText, [/(?:Revenue\s+from\s+Operations|Total\s+Income)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const expenses = cleanAmount(matchFirst(safeText, [/Total\s+Expenses\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i]));
      const netProfit = cleanAmount(matchFirst(safeText, [/(?:Profit\s+after\s+Tax|Net\s+Profit)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*-?[\d,]+(?:\.\d{1,2})?)/i]));
      fields = [
        makeField('periodEnded', 'Period Ended', period, period ? 78 : 0, ocrAvgConfidence),
        makeField('totalRevenue', 'Total Revenue / Income', revenue, revenue ? 82 : 0, ocrAvgConfidence),
        makeField('totalExpenses', 'Total Expenses', expenses, expenses ? 80 : 0, ocrAvgConfidence),
        makeField('netProfit', 'Net Profit / PAT', netProfit, netProfit ? 82 : 0, ocrAvgConfidence),
      ];
      break;
    }

    default: {
      // Investment Proof, Audit-related Document, or Other / Unknown:
      // Extract only safely identifiable universal metadata without guessing.
      const referenceDate = matchFirst(safeText, [
        /(?:Date|Dated)\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2})/i,
      ]);
      const refNo = matchFirst(safeText, [
        /(?:Policy\s*No\.?|Certificate\s*No\.?|UDIN|Ref(?:erence)?\s*No\.?)\s*[:\-]?\s*([A-Z0-9\/\-_]{3,40})/i,
      ]);
      const pan = matchFirst(safeText, [/\b([A-Z]{5}\d{4}[A-Z])\b/]);
      const amount = cleanAmount(
        matchFirst(safeText, [
          /(?:Amount|Total|Premium\s+Paid|Sum\s+Assured)\s*[:\-]?\s*((?:\u20B9|Rs\.?|INR)?\s*[\d,]+(?:\.\d{1,2})?)/i,
        ])
      );
      fields = [
        makeField('referenceNumber', 'Reference / Policy / UDIN', refNo, refNo ? 78 : 0, ocrAvgConfidence),
        makeField('documentDate', 'Document Date', referenceDate, referenceDate ? 78 : 0, ocrAvgConfidence),
        makeField('panNumber', 'PAN (if present)', pan, pan ? 88 : 0, ocrAvgConfidence, { sensitive: true, maskedValue: maskPanNumber(pan) }),
        makeField('amount', 'Amount (if present)', amount, amount ? 74 : 0, ocrAvgConfidence),
      ];
      break;
    }
  }

  const populated = fields.filter((f) => f.value !== null);
  const fieldScoreAvg =
    fields.length === 0
      ? 0
      : Math.round(populated.reduce((sum, f) => sum + f.confidence, 0) / fields.length);

  // Combine real OCR engine confidence and field extraction completeness honestly.
  const overallConfidence =
    populated.length === 0
      ? Math.round(Math.min(40, ocrAvgConfidence * 0.45))
      : Math.round(fieldScoreAvg * 0.6 + (ocrAvgConfidence || 0) * 0.4);

  return {
    fields,
    transactions,
    overallConfidence: Math.max(0, Math.min(100, overallConfidence)),
  };
}
