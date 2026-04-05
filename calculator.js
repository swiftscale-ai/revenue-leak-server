// Revenue Leak Calculator — Calculation Engine

export const CLINIC_CONFIG = {
  'Aesthetics Clinic': {
    icon: '✨',
    tagline: 'Aesthetic treatments & injectables',
    specificQ: {
      label: 'First-Visit Drop-Off Rate',
      question: 'What percentage of new clients do not return after their first treatment?',
      suffix: '%',
      placeholder: 'e.g. 35',
      min: 0, max: 90,
    },
    freqFactor: 3.5,   // annual sessions lost per affected client
    activeRatio: 0.60, // % of DB that are "active" clients
    isCount: false,
  },
  'Dental Clinic': {
    icon: '🦷',
    tagline: 'General, cosmetic & specialist dentistry',
    specificQ: {
      label: 'Recall Miss Rate',
      question: 'What percentage of patients miss their 6-month recall appointment?',
      suffix: '%',
      placeholder: 'e.g. 30',
      min: 0, max: 90,
    },
    freqFactor: 2.0,
    activeRatio: 0.65,
    isCount: false,
  },
  'Cryo Clinic': {
    icon: '❄️',
    tagline: 'Cryotherapy & cold therapy treatments',
    specificQ: {
      label: 'Single-Session Drop-Off Rate',
      question: 'What percentage of clients only book a single session and do not return?',
      suffix: '%',
      placeholder: 'e.g. 40',
      min: 0, max: 90,
    },
    freqFactor: 5.0,
    activeRatio: 0.55,
    isCount: false,
  },
  'Laser Clinic': {
    icon: '⚡',
    tagline: 'Laser hair removal & skin treatments',
    specificQ: {
      label: 'Course Drop-Off Rate',
      question: 'What percentage of clients do not complete their full treatment course?',
      suffix: '%',
      placeholder: 'e.g. 30',
      min: 0, max: 90,
    },
    freqFactor: 4.0,
    activeRatio: 0.58,
    isCount: false,
  },
  'Dermatology Clinic': {
    icon: '🩺',
    tagline: 'Medical & cosmetic dermatology',
    specificQ: {
      label: 'Follow-Up Miss Rate',
      question: 'What percentage of patients fail to book their recommended follow-up appointment?',
      suffix: '%',
      placeholder: 'e.g. 28',
      min: 0, max: 90,
    },
    freqFactor: 2.5,
    activeRatio: 0.62,
    isCount: false,
  },
  'Hair Restoration Clinic': {
    icon: '💆',
    tagline: 'Hair transplant & restoration treatments',
    specificQ: {
      label: 'Monthly Consultation Non-Conversions',
      question: 'How many consultations per month do not convert to a treatment booking?',
      suffix: '',
      placeholder: 'e.g. 15',
      min: 0, max: 200,
    },
    freqFactor: 1.0,
    activeRatio: 0.50,
    isCount: true,
  },
  'Weight Loss Clinic': {
    icon: '🏃',
    tagline: 'Medical weight loss & metabolic health',
    specificQ: {
      label: 'Programme Drop-Off Rate',
      question: 'What percentage of clients drop off before completing their programme?',
      suffix: '%',
      placeholder: 'e.g. 38',
      min: 0, max: 90,
    },
    freqFactor: 7.0,
    activeRatio: 0.65,
    isCount: false,
  },
};

const RESPONSE_TIME_CONFIG = {
  'under-1-hour': { lossRate: 0.05, label: 'Under 1 hour',     scoreDeduct: 0  },
  'same-day':     { lossRate: 0.22, label: 'Same day',          scoreDeduct: 10 },
  'next-day':     { lossRate: 0.40, label: 'Next day',          scoreDeduct: 22 },
  'longer':       { lossRate: 0.55, label: 'Longer than a day', scoreDeduct: 32 },
};

function fmt(n) {
  return '£' + Math.round(n).toLocaleString('en-GB');
}

export function calculate(clinicType, answers) {
  const cfg = CLINIC_CONFIG[clinicType];
  const rtCfg = RESPONSE_TIME_CONFIG[answers.responseTime] || RESPONSE_TIME_CONFIG['same-day'];

  const wkAppts   = Math.max(0, parseFloat(answers.weeklyAppointments) || 0);
  const avgVal    = Math.max(0, parseFloat(answers.avgValue)           || 0);
  const noShow    = Math.max(0, parseFloat(answers.noShowRate)         || 0);
  const dbSize    = Math.max(0, parseFloat(answers.databaseSize)       || 0);
  const specRate  = Math.max(0, parseFloat(answers.specificRate)       || 0);

  // ── Leak 1: No-Show & Late Cancellations ─────────────────────────────────
  const monthlyNoShow = wkAppts * (noShow / 100) * avgVal * 4.33;

  // ── Leak 2: After-Hours Enquiry Loss ──────────────────────────────────────
  // Estimate monthly enquiries as 20% of monthly appointment volume
  const monthlyEnquiries  = Math.max(12, wkAppts * 4.33 * 0.20);
  const monthlyEnquiry    = monthlyEnquiries * rtCfg.lossRate * avgVal * 0.30;

  // ── Leak 3: Recall / Retention / Course Completion ───────────────────────
  let monthlyRetention;
  if (cfg.isCount) {
    // Hair restoration: count of non-converting consultations × treatment value
    monthlyRetention = specRate * avgVal * 0.80;
  } else {
    const activeClients  = dbSize * cfg.activeRatio;
    monthlyRetention     = activeClients * (specRate / 100) * avgVal * cfg.freqFactor / 12;
  }

  // ── Leak 4: Dormant Database ──────────────────────────────────────────────
  const dormantCount   = dbSize * 0.22;
  const monthlyDormant = (dormantCount * avgVal * 0.13) / 12;

  // ── Totals ────────────────────────────────────────────────────────────────
  const totalMonthly = Math.round(monthlyNoShow + monthlyEnquiry + monthlyRetention + monthlyDormant);
  const totalAnnual  = totalMonthly * 12;

  // ── Score (0–100, higher = better) ───────────────────────────────────────
  let score = 100;

  // No-show deduction
  if      (noShow > 20) score -= 30;
  else if (noShow > 15) score -= 22;
  else if (noShow > 10) score -= 14;
  else if (noShow > 5)  score -= 7;
  else                  score -= 2;

  // Response time deduction
  score -= rtCfg.scoreDeduct;

  // Specific rate deduction
  if (!cfg.isCount) {
    if      (specRate > 50) score -= 28;
    else if (specRate > 35) score -= 20;
    else if (specRate > 20) score -= 12;
    else if (specRate > 10) score -= 5;
    else                    score -= 1;
  } else {
    if      (specRate > 30) score -= 24;
    else if (specRate > 20) score -= 16;
    else if (specRate > 10) score -= 9;
    else                    score -= 3;
  }

  // Database size penalty (larger unmanaged DB = more risk)
  if      (dbSize > 2000) score -= 8;
  else if (dbSize > 1000) score -= 5;
  else if (dbSize > 500)  score -= 3;
  else                    score -= 1;

  score = Math.max(5, Math.min(95, score));

  // ── Grade ─────────────────────────────────────────────────────────────────
  let grade, gradeLabel, gradeColor;
  if      (score >= 82) { grade = 'A'; gradeLabel = 'Strong';     gradeColor = '#10B981'; }
  else if (score >= 67) { grade = 'B'; gradeLabel = 'Good';       gradeColor = '#6366F1'; }
  else if (score >= 52) { grade = 'C'; gradeLabel = 'Average';    gradeColor = '#F59E0B'; }
  else if (score >= 37) { grade = 'D'; gradeLabel = 'Vulnerable'; gradeColor = '#F97316'; }
  else                  { grade = 'F'; gradeLabel = 'Critical';   gradeColor = '#EF4444'; }

  // ── Leaks breakdown ───────────────────────────────────────────────────────
  const leaks = [
    {
      id: 'noshow',
      name: 'No-Shows & Late Cancellations',
      monthly: Math.round(monthlyNoShow),
      description: `${noShow}% no-show rate across ${wkAppts} weekly appointments`,
      icon: '🚫',
      color: '#EF4444',
    },
    {
      id: 'enquiry',
      name: 'After-Hours Enquiry Loss',
      monthly: Math.round(monthlyEnquiry),
      description: `${Math.round(rtCfg.lossRate * 100)}% of enquiries lost — response time: ${rtCfg.label.toLowerCase()}`,
      icon: '📞',
      color: '#F59E0B',
    },
    {
      id: 'retention',
      name: cfg.specificQ.label,
      monthly: Math.round(monthlyRetention),
      description: cfg.isCount
        ? `${specRate} non-converting consultations per month × ${fmt(avgVal)} treatment value`
        : `${specRate}% rate affecting ~${Math.round(dbSize * cfg.activeRatio * specRate / 100)} clients`,
      icon: '🔄',
      color: '#8B5CF6',
    },
    {
      id: 'dormant',
      name: 'Dormant Database',
      monthly: Math.round(monthlyDormant),
      description: `~${Math.round(dormantCount)} lapsed clients with no reactivation system in place`,
      icon: '💤',
      color: '#6366F1',
    },
  ].sort((a, b) => b.monthly - a.monthly);

  return {
    score,
    grade,
    gradeLabel,
    gradeColor,
    totalMonthly,
    totalAnnual,
    leaks,
    clinicType,
    answers: {
      weeklyAppointments: wkAppts,
      avgValue: avgVal,
      noShowRate: noShow,
      databaseSize: dbSize,
      specificRate: specRate,
      responseTime: answers.responseTime,
    },
  };
}

export function buildSmsText(name, results, bookingUrl, senderName) {
  const firstName = name.trim().split(' ')[0];
  const topLeak   = results.leaks[0];
  return [
    `Hi ${firstName} — your Revenue Leak Score is ${results.score}/100 (Grade ${results.grade}).`,
    ``,
    `You're potentially leaking ${fmt(results.totalMonthly)}/month — ${fmt(results.totalAnnual)}/year.`,
    ``,
    `Biggest leak: ${topLeak.name} (~${fmt(topLeak.monthly)}/mo).`,
    ``,
    `Book a free 20-min call to see how to recover this:`,
    bookingUrl,
    ``,
    `— ${senderName}`,
  ].join('\n');
}
