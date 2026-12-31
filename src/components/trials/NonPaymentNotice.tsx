import { ShieldAlert } from "lucide-react";

export function NonPaymentNotice() {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <p>
        <strong>Zero-Fee Trial Policy:</strong> Touchline trials never charge an application or
        attendance fee. Do not pay anyone for a trial — report any payment request immediately.
      </p>
    </div>
  );
}
