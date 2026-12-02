import { useState } from 'react';

/** Состояние формы жалобы на сообщество и отправки обращения. */
export default function useReportState() {
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMode, setReportMode] = useState('choose');
  const [reportCategory, setReportCategory] = useState('spam');
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  return {
    reportOpen, setReportOpen,
    reportMode, setReportMode,
    reportCategory, setReportCategory,
    reportReason, setReportReason,
    reportSubmitting, setReportSubmitting,
  };
}
