import type { OcrDocumentType } from '../../types/ocr.ts';

export interface ClassificationResult {
  documentType: OcrDocumentType;
  confidence: number; // 0-100
  runnerUpType: OcrDocumentType | null;
  matchedSignals: string[];
}

interface ClassificationRule {
  type: Exclude<OcrDocumentType, 'Other / Unknown'>;
  patterns: Array<{ regex: RegExp; weight: number; label: string }>;
  negativePatterns?: Array<{ regex: RegExp; penalty: number }>;
}

const RULES: ClassificationRule[] = [
  {
    type: 'PAN Card',
    patterns: [
      { regex: /income\s+tax\s+department/i, weight: 0.35, label: 'income_tax_dept' },
      { regex: /permanent\s+account\s+number/i, weight: 0.45, label: 'pan_heading' },
      { regex: /\bpan\s*(?:card|no|number)?\b/i, weight: 0.15, label: 'pan_keyword' },
      { regex: /\b[A-Z]{5}\d{4}[A-Z]\b/, weight: 0.25, label: 'pan_regex' },
      { regex: /govt\.?\s+of\s+india|government\s+of\s+india/i, weight: 0.1, label: 'govt_india' },
      { regex: /father'?s?\s+name/i, weight: 0.15, label: 'fathers_name' },
    ],
    negativePatterns: [
      { regex: /\bform\s*(?:no\.?\s*)?16\b/i, penalty: 0.45 },
      { regex: /\bgstr[-\s]?[1239]/i, penalty: 0.5 },
      { regex: /tax\s+invoice/i, penalty: 0.45 },
    ],
  },
  {
    type: 'Aadhaar Card',
    patterns: [
      { regex: /\baadhaa?r\b/i, weight: 0.4, label: 'aadhaar_keyword' },
      { regex: /unique\s+identification\s+authority|\buidai\b/i, weight: 0.45, label: 'uidai' },
      { regex: /mera\s+aadhaar|meri\s+pehchan/i, weight: 0.35, label: 'aadhaar_tagline' },
      { regex: /\b(?:XXXX-XXXX-\d{4}|[2-9]\d{3}[\s-]\d{4}[\s-]\d{4})\b/, weight: 0.25, label: 'aadhaar_digits' },
      { regex: /year\s+of\s+birth|\bdob\b|date\s+of\s+birth/i, weight: 0.1, label: 'dob' },
    ],
    negativePatterns: [
      { regex: /permanent\s+account\s+number/i, penalty: 0.4 },
      { regex: /tax\s+invoice/i, penalty: 0.45 },
    ],
  },
  {
    type: 'GST Return',
    patterns: [
      { regex: /\bgstr[-\s]?(?:1|2a|2b|3b|4|9|9c)\b/i, weight: 0.5, label: 'gstr_form' },
      { regex: /goods\s+and\s+services\s+tax\s+return|\bgst\s+return\b/i, weight: 0.35, label: 'gst_return_heading' },
      { regex: /\bgstin\b/i, weight: 0.15, label: 'gstin_label' },
      { regex: /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/, weight: 0.15, label: 'gstin_regex' },
      { regex: /taxable\s+(?:value|turnover)|outward\s+supplies|input\s+tax\s+credit|\bitc\b/i, weight: 0.2, label: 'gst_fields' },
      { regex: /\barn\b|filing\s+date|return\s+period/i, weight: 0.15, label: 'filing_meta' },
    ],
    negativePatterns: [{ regex: /\btax\s+invoice\b/i, penalty: 0.35 }],
  },
  {
    type: 'Sales Invoice',
    patterns: [
      { regex: /\btax\s+invoice\b|\bsales\s+invoice\b|\binvoice\s*(?:no|number|#)/i, weight: 0.4, label: 'invoice_heading' },
      { regex: /bill\s+to|buyer|recipient|customer\s+name/i, weight: 0.2, label: 'customer_block' },
      { regex: /\bgstin\b|\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i, weight: 0.15, label: 'gstin' },
      { regex: /\bcgst\b|\bsgst\b|\bigst\b/i, weight: 0.2, label: 'gst_tax_lines' },
      { regex: /taxable\s+(?:amount|value)|sub\s*total|grand\s+total|total\s+amount/i, weight: 0.15, label: 'totals' },
      { regex: /hsn|sac/i, weight: 0.1, label: 'hsn_sac' },
    ],
    negativePatterns: [{ regex: /\bgstr[-\s]?(?:1|2a|2b|3b|4|9|9c)\b/i, penalty: 0.5 }],
  },
  {
    type: 'Purchase Invoice',
    patterns: [
      { regex: /\bpurchase\s+invoice\b|\bvendor\s+invoice\b|\bsupplier\s+invoice\b|\bpurchase\s+bill\b/i, weight: 0.55, label: 'purchase_heading' },
      { regex: /\btax\s+invoice\b|\binvoice\s*(?:no|number|#)/i, weight: 0.25, label: 'invoice_heading' },
      { regex: /\bpurchase\s+order|\bpo\s*(?:no|number)/i, weight: 0.2, label: 'po_ref' },
      { regex: /\bcgst\b|\bsgst\b|\bigst\b/i, weight: 0.15, label: 'gst_tax_lines' },
      { regex: /\bvendor\b|\bsupplier\b/i, weight: 0.15, label: 'supplier_keyword' },
    ],
    negativePatterns: [{ regex: /\bgstr[-\s]?(?:1|2a|2b|3b|4|9|9c)\b/i, penalty: 0.5 }],
  },
  {
    type: 'Bank Statement',
    patterns: [
      { regex: /\bbank\s+statement\b|\bstatement\s+of\s+account\b|\baccount\s+statement\b/i, weight: 0.45, label: 'statement_heading' },
      { regex: /opening\s+balance/i, weight: 0.25, label: 'opening_balance' },
      { regex: /closing\s+balance/i, weight: 0.25, label: 'closing_balance' },
      { regex: /\bifsc\b|\bmicr\b|account\s+(?:no|number)/i, weight: 0.2, label: 'bank_meta' },
      { regex: /\bdebit\b.*\bcredit\b|\bwithdrawal\b.*\bdeposit\b/is, weight: 0.2, label: 'ledger_cols' },
      { regex: /\bupi\b|\bneft\b|\brtgs\b|\bimps\b/i, weight: 0.15, label: 'txn_modes' },
    ],
  },
  {
    type: 'Form 16',
    patterns: [
      { regex: /\bform\s*(?:no\.?\s*)?16\b/i, weight: 0.5, label: 'form16_heading' },
      { regex: /certificate\s+under\s+section\s+203/i, weight: 0.4, label: 'sec_203' },
      { regex: /part\s*[-–]?\s*[ab]\b/i, weight: 0.15, label: 'part_ab' },
      { regex: /\btraces\b|\btan\s+of\s+the\s+deductor/i, weight: 0.25, label: 'tan_traces' },
      { regex: /tax\s+deducted\s+at\s+source|\btds\b/i, weight: 0.15, label: 'tds' },
      { regex: /assessment\s+year/i, weight: 0.15, label: 'ay' },
    ],
  },
  {
    type: 'Salary Statement',
    patterns: [
      { regex: /\bsalary\s+slip\b|\bpay\s*slip\b|\bsalary\s+statement\b|\bearnings\s+statement\b/i, weight: 0.5, label: 'salary_heading' },
      { regex: /basic\s+salary|\bhra\b|house\s+rent\s+allowance/i, weight: 0.25, label: 'salary_components' },
      { regex: /provident\s+fund|\bepf\b|professional\s+tax/i, weight: 0.2, label: 'deductions' },
      { regex: /net\s+pay|take\s+home|gross\s+earnings/i, weight: 0.2, label: 'net_pay' },
      { regex: /employee\s+(?:id|code|name)/i, weight: 0.15, label: 'employee_meta' },
    ],
    negativePatterns: [{ regex: /\bform\s*(?:no\.?\s*)?16\b/i, penalty: 0.4 }],
  },
  {
    type: 'Investment Proof',
    patterns: [
      { regex: /section\s+80[cCdDgG]|\b80c\b|\b80d\b|\b80ccd\b/i, weight: 0.4, label: 'sec_80' },
      { regex: /investment\s+proof|premium\s+receipt|\belss\b|\bppf\b|\bnps\b|\blic\b/i, weight: 0.35, label: 'investment_keywords' },
      { regex: /policy\s+(?:no|number)|sum\s+assured|life\s+insurance|health\s+insurance/i, weight: 0.25, label: 'insurance_fields' },
      { regex: /home\s+loan\s+interest\s+certificate|housing\s+loan/i, weight: 0.3, label: 'home_loan_cert' },
    ],
  },
  {
    type: 'Balance Sheet',
    patterns: [
      { regex: /\bbalance\s+sheet\b/i, weight: 0.55, label: 'bs_heading' },
      { regex: /equity\s+and\s+liabilities|shareholder'?s?\s+funds/i, weight: 0.25, label: 'equity_liab' },
      { regex: /non[-\s]?current\s+assets|current\s+assets/i, weight: 0.25, label: 'assets' },
      { regex: /reserves\s+and\s+surplus|share\s+capital/i, weight: 0.2, label: 'reserves' },
      { regex: /total\s+assets|total\s+liabilities/i, weight: 0.2, label: 'bs_totals' },
    ],
  },
  {
    type: 'Profit and Loss Statement',
    patterns: [
      { regex: /profit\s+(?:and|&)\s+loss|statement\s+of\s+profit|income\s+statement/i, weight: 0.55, label: 'pl_heading' },
      { regex: /revenue\s+from\s+operations|total\s+income/i, weight: 0.25, label: 'revenue' },
      { regex: /total\s+expenses|depreciation\s+and\s+amortization/i, weight: 0.2, label: 'expenses' },
      { regex: /profit\s+before\s+tax|profit\s+after\s+tax|net\s+profit|\bebitda\b/i, weight: 0.25, label: 'pat' },
      { regex: /earnings\s+per\s+share|\beps\b/i, weight: 0.15, label: 'eps' },
    ],
  },
  {
    type: 'Audit-related Document',
    patterns: [
      { regex: /independent\s+auditor'?s?\s+report|tax\s+audit\s+report|\bform\s*3c[abd]\b/i, weight: 0.55, label: 'audit_heading' },
      { regex: /statutory\s+audit|internal\s+audit|audit\s+trail|section\s+44ab/i, weight: 0.35, label: 'audit_terms' },
      { regex: /chartered\s+accountants|\bfrn\b|membership\s+no\.?|\budin\b/i, weight: 0.25, label: 'ca_credentials' },
      { regex: /true\s+and\s+fair\s+view|opinion\s+paragraph/i, weight: 0.25, label: 'audit_opinion' },
    ],
  },
];

/**
 * Classifies extracted OCR text across supported Indian CA document categories.
 * Returns 'Other / Unknown' when confidence is low instead of forcing a guess.
 */
export function classifyDocumentText(
  text: string,
  hint?: { requirementTitle?: string; documentType?: string }
): ClassificationResult {
  const normalized = (text || '').trim();
  if (normalized.length < 15) {
    return {
      documentType: 'Other / Unknown',
      confidence: 0,
      runnerUpType: null,
      matchedSignals: [],
    };
  }

  const scored: Array<{ type: Exclude<OcrDocumentType, 'Other / Unknown'>; score: number; signals: string[] }> = [];

  for (const rule of RULES) {
    let score = 0;
    const signals: string[] = [];

    for (const p of rule.patterns) {
      if (p.regex.test(normalized)) {
        score += p.weight;
        signals.push(p.label);
      }
    }
    for (const neg of rule.negativePatterns ?? []) {
      if (neg.regex.test(normalized)) {
        score -= neg.penalty;
      }
    }

    // Gentle disambiguation hint ONLY when choosing between Sales vs Purchase Invoice.
    if (
      score >= 0.35 &&
      (rule.type === 'Purchase Invoice' || rule.type === 'Sales Invoice') &&
      hint
    ) {
      const hintText = `${hint.documentType ?? ''} ${hint.requirementTitle ?? ''}`.toLowerCase();
      if (rule.type === 'Purchase Invoice' && /\bpurchase|vendor|supplier|inward\b/.test(hintText)) {
        score += 0.2;
        signals.push('hint_purchase');
      } else if (rule.type === 'Sales Invoice' && /\bsales|customer|outward\b/.test(hintText)) {
        score += 0.2;
        signals.push('hint_sales');
      }
    }

    scored.push({
      type: rule.type,
      score: Math.max(0, Math.min(1, score)),
      signals,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];

  // Do NOT force classification when signal is weak or text is too ambiguous.
  if (!top || top.score < 0.35) {
    return {
      documentType: 'Other / Unknown',
      confidence: Math.round((top?.score ?? 0) * 100),
      runnerUpType: top && top.score > 0.15 ? top.type : null,
      matchedSignals: top?.signals ?? [],
    };
  }

  // Lower confidence honestly when the runner-up is very close.
  const margin = top.score - (second?.score ?? 0);
  const adjustedScore =
    margin < 0.1 && (second?.score ?? 0) > 0.3
      ? Math.max(0.35, top.score * 0.72)
      : top.score;

  return {
    documentType: top.type,
    confidence: Math.min(98, Math.round(adjustedScore * 100)),
    runnerUpType: second && second.score >= 0.2 ? second.type : null,
    matchedSignals: top.signals,
  };
}
