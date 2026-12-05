"use client";

import { useState, useTransition, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Save, AlertCircle, X, Printer, FileText, Plus,
} from "lucide-react";
import { Input, Select } from "@/components/ui/input";
import { formatMoney, bahtText } from "@/lib/thai/number";
import {
  createBillingSlipAction,
  updateBillingSlipAction,
} from "@/app/receipts/actions";
import { BillingFormPrintPickerDialog } from "@/components/forms/billing-form-print-picker";

type Customer = {
  id: number;
  code: string;
  name: string;
  taxId: string | null;
  defaultBranchCode: string | null;
  address1: string | null;
  address2: string | null;
  address3: string | null;
  province: string | null;
  tel: string | null;
};

type Product = {
  id: number;
  code: string;
  name: string;
  unit: string | null;
  price: number;
};

type ItemRow = {
  lineNo: string;
  productCode: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
};

export type BillingSlipFormInitial = {
  id?: number;
  docNo?: string;
  docDate: string;
  dueDate: string | null;
  paymentTermsDays: number;
  customerId: number | null;
  customerCode: string;
  customerName: string;
  customerTaxId: string | null;
  customerBranch: string | null;
  customerAddress: string | null;
  customerTel: string | null;
  customerProvince: string | null;
  customerEmail: string | null;
  contactName: string | null;
  contactTel: string | null;
  preparedBy: string | null;
  shippingMethod: string | null;
  referenceDocNo: string | null;
  discount: number;
  vatRate: number;
  withholdingTaxRate: number;
  paymentDate: string | null;
  receiptNo: string | null;
  paidAmount: number;
  paymentMethod: string | null;
  remark: string | null;
  memo: string | null;
  remark1: string | null;
  items: ItemRow[];
};

const EMPTY_ROW: ItemRow = {
  lineNo: "",
  productCode: "",
  description: "",
  quantity: "",
  unit: "",
  unitPrice: "0",
};

const MIN_ROWS = 14;

function fillRows(items: ItemRow[]): ItemRow[] {
  const copy = items.length > 0 ? [...items] : [];
  while (copy.length < MIN_ROWS) copy.push({ ...EMPTY_ROW });
  return copy;
}

function splitAddress(addr: string | null): [string, string, string] {
  if (!addr) return ["", "", ""];
  const parts = addr.split("\n");
  return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? ""];
}

/** a row with nothing typed into it anywhere — the kind fillRows() pads the table out with */
function isRowBlank(it: ItemRow): boolean {
  return (
    !it.description.trim() &&
    !it.lineNo.trim() &&
    !it.productCode &&
    !(parseFloat(it.quantity) || 0) &&
    !(parseFloat(it.unitPrice) || 0)
  );
}

/** grows a textarea's height to fit its content, so multi-line item descriptions stay fully visible */
function autoGrow(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

const PAY_METHODS = ["CASH", "Transfer", "Cheque", "Credit Card", "Not Yet"];

export function BillingSlipForm({
  mode,
  initial,
  customers,
  products,
  previewDocNo,
  backHref = "/receipts",
}: {
  mode: "new" | "edit";
  initial: BillingSlipFormInitial;
  customers: Customer[];
  products: Product[];
  previewDocNo?: string;
  /** where to go after saving (e.g. "/billing" when opened from the ใบแจ้งหนี้ list) */
  backHref?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!savedToast) return;
    const t = setTimeout(() => setSavedToast(null), 1800);
    return () => clearTimeout(t);
  }, [savedToast]);

  const [docDate, setDocDate] = useState(initial.docDate);
  const [dueDate, setDueDate] = useState(initial.dueDate ?? "");
  const [terms, setTerms] = useState(initial.paymentTermsDays);
  const [docNo, setDocNo] = useState(initial.docNo ?? previewDocNo ?? "");

  const initAddr = splitAddress(initial.customerAddress);
  const [customerId, setCustomerId] = useState<number | null>(initial.customerId);
  const [customerCode, setCustomerCode] = useState(initial.customerCode ?? "");
  const [customerName, setCustomerName] = useState(initial.customerName);
  const [customerTaxId, setCustomerTaxId] = useState(initial.customerTaxId ?? "");
  const [customerBranch, setCustomerBranch] = useState(initial.customerBranch ?? "");
  const [addr1, setAddr1] = useState(initAddr[0]);
  const [addr2, setAddr2] = useState(initAddr[1]);
  const [addr3, setAddr3] = useState(initAddr[2]);
  const [customerTel, setCustomerTel] = useState(initial.customerTel ?? "");
  const [customerEmail, setCustomerEmail] = useState(initial.customerEmail ?? "");
  const [contactName, setContactName] = useState(initial.contactName ?? "");
  const [contactTel, setContactTel] = useState(initial.contactTel ?? "");
  const [preparedBy, setPreparedBy] = useState(initial.preparedBy ?? "");
  const [shippingMethod, setShippingMethod] = useState(initial.shippingMethod ?? "");
  const [referenceDocNo, setReferenceDocNo] = useState(initial.referenceDocNo ?? "");

  const [discount, setDiscount] = useState(String(initial.discount));
  const [vatRate, setVatRate] = useState(String(initial.vatRate));

  const [paymentDate, setPaymentDate] = useState(initial.paymentDate ?? "");
  const [receiptNo, setReceiptNo] = useState(initial.receiptNo ?? "");
  const [paidAmount, setPaidAmount] = useState(String(initial.paidAmount ?? 0));
  const [paymentMethod, setPaymentMethod] = useState(
    initial.paymentMethod ?? "Not Yet",
  );
  const [remark, setRemark] = useState(initial.remark ?? "");

  const [memo, setMemo] = useState(initial.memo ?? "");
  const [remark1, setRemark1] = useState(
    initial.remark1 ?? "สินค้าซื้อแล้วไม่รับเปลี่ยนหรือคืนในทุกกรณี",
  );

  const [items, setItems] = useState<ItemRow[]>(fillRows(initial.items));

  // แถวรายการ: Enter เลื่อนไปช่องถัดไปในแถวเดียวกัน (แบบสเปรดชีต) —
  // Shift+Enter ในช่องรายการยังคงขึ้นบรรทัดใหม่ได้ตามเดิม
  const descRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const qtyRefs = useRef<Array<HTMLInputElement | null>>([]);
  const unitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const priceRefs = useRef<Array<HTMLInputElement | null>>([]);

  function focusAndSelect(el: HTMLInputElement | HTMLTextAreaElement | null | undefined) {
    if (!el) return;
    el.focus();
    el.select();
  }

  function descEnterToNext(e: React.KeyboardEvent<HTMLTextAreaElement>, i: number) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      focusAndSelect(qtyRefs.current[i]);
    }
  }

  function fieldEnterToNext(
    e: React.KeyboardEvent<HTMLInputElement>,
    next: HTMLInputElement | HTMLTextAreaElement | null | undefined,
  ) {
    if (e.key === "Enter") {
      e.preventDefault();
      focusAndSelect(next);
    }
  }

  const totals = useMemo(() => {
    const subtotal = items.reduce((s, it) => {
      const q = parseFloat(it.quantity) || 0;
      const p = parseFloat(it.unitPrice) || 0;
      return s + q * p;
    }, 0);
    const dc = parseFloat(discount) || 0;
    const vr = parseFloat(vatRate) || 0;
    const before = +(subtotal - dc).toFixed(2);
    const vat = +((before * vr) / 100).toFixed(2);
    const total = +(before + vat).toFixed(2);
    const paid = parseFloat(paidAmount) || 0;
    const overdue = Math.max(0, total - paid);
    return { subtotal, before, vat, total, paid, overdue };
  }, [items, discount, vatRate, paidAmount]);

  function pickCustomer(c: Customer) {
    setCustomerId(c.id);
    setCustomerCode(c.code);
    setCustomerName(c.name);
    setCustomerTaxId(c.taxId ?? "");
    setCustomerBranch(c.defaultBranchCode ?? "");
    setAddr1(c.address1 ?? "");
    setAddr2(c.address2 ?? "");
    setAddr3(c.address3 ?? "");
    setCustomerTel(c.tel ?? "");
  }

  function lookupByCustomerCode(code: string) {
    const t = code.trim();
    if (!t) return;
    const c = customers.find(
      (x) => x.code.trim().toLowerCase() === t.toLowerCase(),
    );
    if (c) pickCustomer(c);
  }

  function updateItem(idx: number, key: keyof ItemRow, value: string) {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: value } : r)));
  }

  function pickProduct(rowIdx: number, productId: number) {
    const p = products.find((x) => x.id === productId);
    if (!p) return;
    setItems((prev) =>
      prev.map((r, i) =>
        i === rowIdx
          ? {
              ...r,
              productCode: p.code,
              description: p.name,
              unit: p.unit ?? "",
              unitPrice: String(p.price),
            }
          : r,
      ),
    );
  }

  function addRow() {
    setItems((prev) => [...prev, { ...EMPTY_ROW }]);
  }

  function removeRow(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function buildFormData(): FormData {
    const fd = new FormData();
    fd.set("docDate", docDate);
    fd.set("dueDate", dueDate);
    fd.set("paymentTermsDays", String(terms));
    if (
      mode === "new" &&
      docNo.trim() &&
      docNo.trim() !== (previewDocNo ?? "").trim()
    ) {
      fd.set("customDocNo", docNo.trim());
    }
    if (customerId !== null) fd.set("customerId", String(customerId));
    fd.set("customerCode", customerCode);
    fd.set("customerName", customerName);
    fd.set("customerTaxId", customerTaxId);
    fd.set("customerBranch", customerBranch);
    fd.set("customerAddress", [addr1, addr2, addr3].filter(Boolean).join("\n"));
    fd.set("customerTel", customerTel);
    fd.set("customerEmail", customerEmail);
    fd.set("contactName", contactName);
    fd.set("contactTel", contactTel);
    fd.set("preparedBy", preparedBy);
    fd.set("shippingMethod", shippingMethod);
    fd.set("referenceDocNo", referenceDocNo);
    fd.set("discount", discount);
    fd.set("vatRate", vatRate);
    fd.set("paymentDate", paymentDate);
    fd.set("receiptNo", receiptNo);
    fd.set("paidAmount", paidAmount);
    fd.set("paymentMethod", paymentMethod);
    fd.set("remark", remark);
    fd.set("memo", memo);
    fd.set("remark1", remark1);

    // keep blank rows the user left in the middle on purpose (visual spacers between groups);
    // only drop the trailing run of untouched placeholder rows fillRows() pads the table with.
    let lastContentIdx = -1;
    items.forEach((it, i) => {
      if (!isRowBlank(it)) lastContentIdx = i;
    });
    const validItems = items
      .slice(0, lastContentIdx + 1)
      .map((it) => {
        const q = parseFloat(it.quantity) || 0;
        const p = parseFloat(it.unitPrice) || 0;
        // เว้นว่าง = ไม่มีเลขลำดับ (null) — จะไม่พิมพ์เลขในแถวนั้น
        const ln = it.lineNo.trim() ? parseInt(it.lineNo, 10) : NaN;
        return {
          lineNo: Number.isNaN(ln) ? null : ln,
          productCode: it.productCode || null,
          description: it.description,
          quantity: q,
          unit: it.unit || null,
          unitPrice: p,
          amount: +(q * p).toFixed(2),
        };
      });
    fd.set("items_json", JSON.stringify(validItems));
    return fd;
  }

  function onSubmit() {
    setError(null);
    const fd = buildFormData();
    startTransition(async () => {
      const res =
        mode === "new"
          ? await createBillingSlipAction(fd)
          : await updateBillingSlipAction(initial.id!, fd);
      if (res?.error) {
        setError(res.error);
        return;
      }
      setSavedToast("บันทึกเรียบร้อยแล้ว");
      setTimeout(() => router.push(backHref), 600);
    });
  }

  return (
    <>
      {savedToast && (
        <div className="fixed left-1/2 top-6 z-[60] -translate-x-1/2 rounded-lg border border-green-300 bg-green-50 px-5 py-3 shadow-lg">
          <div className="flex items-center gap-2 text-sm font-semibold text-green-800">
            ✓ {savedToast}
          </div>
        </div>
      )}

      <div className="flex gap-2 text-[12px]">
        {/* MAIN FORM */}
        <div className="flex flex-1 flex-col rounded border border-sky-300 bg-white">
          {/* Title */}
          <div className="flex items-end justify-between border-b border-sky-300 bg-white px-3 py-1.5">
            <div>
              <h1 className="text-lg font-bold text-blue-900">
                ใบวางบิล / ใบเสร็จรับเงิน{" "}
                <span className="italic">(Billing Slip)</span>
              </h1>
              <p className="text-[11px] text-zinc-500">
                ราคายังไม่รวมภาษีมูลค่าเพิ่ม ( VAT Exclude )
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-zinc-700">อัตราภาษีร้อยละ</span>
              <Input
                type="number"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                className="h-7 w-12 text-center font-bold text-red-600 tabular-nums"
              />
              <div className="rounded border border-sky-400 bg-sky-100 px-3 py-1 text-right">
                <div className="text-[10px] text-sky-800">เลขที่เอกสาร</div>
                <div className="font-mono text-base font-bold text-rose-700">
                  {docNo || "—"}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          )}

          {/* Header (sky-blue panel) */}
          <div className="border-b border-sky-300 bg-sky-100/70 px-3 py-2">
            <div className="grid grid-cols-12 items-end gap-2">
              <div className="col-span-3">
                <Lbl>เลขผู้เสียภาษีผู้ซื้อ</Lbl>
                <Input
                  value={customerTaxId}
                  onChange={(e) => setCustomerTaxId(e.target.value)}
                  maxLength={13}
                  className="h-7 bg-white font-mono"
                />
              </div>
              <div className="col-span-2">
                <Lbl>สาขาผู้ซื้อ</Lbl>
                <Input
                  value={customerBranch}
                  onChange={(e) => setCustomerBranch(e.target.value)}
                  maxLength={5}
                  className="h-7 bg-white text-center font-mono"
                  placeholder="00000"
                />
              </div>
              <div className="col-span-2">
                <Lbl>วันที่ใบวางบิล</Lbl>
                <Input
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="h-7 bg-white text-center"
                  placeholder="YYYY-MM-DD"
                />
              </div>
              <div className="col-span-1">
                <Lbl>TERM</Lbl>
                <Input
                  type="number"
                  value={terms}
                  onChange={(e) => setTerms(parseInt(e.target.value) || 0)}
                  className="h-7 bg-white text-center font-semibold tabular-nums"
                />
              </div>
              <div className="col-span-2">
                <Lbl>วันที่ครบกำหนด</Lbl>
                <Input
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-7 bg-white text-center"
                  placeholder="YYYY-MM-DD"
                />
              </div>
              <div className="col-span-2">
                <Lbl>เลขที่ใบวางบิล</Lbl>
                <Input
                  value={docNo}
                  onChange={(e) => setDocNo(e.target.value)}
                  disabled={mode === "edit"}
                  className="h-7 bg-yellow-50 text-center font-mono font-semibold"
                  placeholder="BS61/11-00001"
                />
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-12 items-end gap-2">
              <div className="col-span-2">
                <Lbl>รหัสลูกค้า</Lbl>
                <Input
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value)}
                  onBlur={(e) => lookupByCustomerCode(e.target.value)}
                  list="receipt-customer-codes"
                  className="h-7 bg-white font-mono"
                  placeholder="รหัส แล้ว Tab"
                />
                <datalist id="receipt-customer-codes">
                  {customers.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </datalist>
              </div>
              <div className="col-span-6">
                <Lbl>รายชื่อลูกค้า</Lbl>
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="h-7 bg-yellow-50 font-medium"
                  required
                />
              </div>
              <div className="col-span-2">
                <Lbl>อ้างถึงเอกสาร</Lbl>
                <Input
                  value={referenceDocNo}
                  onChange={(e) => setReferenceDocNo(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
              <div className="col-span-2">
                <Lbl>พนักงานขาย</Lbl>
                <Input
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-12 items-end gap-2">
              <div className="col-span-6">
                <Lbl>ที่อยู่ 1</Lbl>
                <Input
                  value={addr1}
                  onChange={(e) => setAddr1(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
              <div className="col-span-2">
                <Lbl>โทรศัพท์ พนง.ขาย</Lbl>
                <Input
                  value={customerTel}
                  onChange={(e) => setCustomerTel(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
              <div className="col-span-4">
                <Lbl>email พนง.ขาย</Lbl>
                <Input
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-12 items-end gap-2">
              <div className="col-span-6">
                <Lbl>ที่อยู่ 2</Lbl>
                <Input
                  value={addr2}
                  onChange={(e) => setAddr2(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
              <div className="col-span-2">
                <Lbl>ขนส่งโดย</Lbl>
                <Input
                  value={shippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-12 items-end gap-2">
              <div className="col-span-6">
                <Lbl>ที่อยู่ 3</Lbl>
                <Input
                  value={addr3}
                  onChange={(e) => setAddr3(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
              <div className="col-span-3">
                <Lbl>ชื่อผู้ติดต่อ</Lbl>
                <Input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="h-7 bg-white"
                  placeholder="คุณสมหวัง พลอยยินดี"
                />
              </div>
              <div className="col-span-3">
                <Lbl>โทรศัพท์</Lbl>
                <Input
                  value={contactTel}
                  onChange={(e) => setContactTel(e.target.value)}
                  className="h-7 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Items table — same layout/data entry as the invoice form */}
          <div
            className="overflow-auto"
            style={{ maxHeight: "calc(100vh - 32rem)" }}
          >
            <table className="w-full border-collapse text-[12px]">
              <thead className="sticky top-0 z-10 bg-sky-200 text-sky-900">
                <tr>
                  <th className="w-[88px] border border-sky-300 px-1.5 py-1 text-center font-semibold">
                    รหัส<div className="text-[9px] font-normal italic text-sky-700">Code</div>
                  </th>
                  <th className="w-[42px] border border-sky-300 px-1 py-1 text-center font-semibold">
                    ลำดับ<div className="text-[9px] font-normal italic text-sky-700">No.</div>
                  </th>
                  <th className="border border-sky-300 px-1.5 py-1 text-center font-semibold">
                    รายการ<div className="text-[9px] font-normal italic text-sky-700">Description</div>
                  </th>
                  <th className="w-[80px] border border-sky-300 px-1 py-1 text-center font-semibold">
                    จำนวน<div className="text-[9px] font-normal italic text-sky-700">Quantity</div>
                  </th>
                  <th className="w-[60px] border border-sky-300 px-1 py-1 text-center font-semibold">
                    หน่วย<div className="text-[9px] font-normal italic text-sky-700">Unit</div>
                  </th>
                  <th className="w-[90px] border border-sky-300 px-1 py-1 text-center font-semibold">
                    ราคาต่อหน่วย<div className="text-[9px] font-normal italic text-sky-700">UnitPrice</div>
                  </th>
                  <th className="w-[100px] border border-sky-300 px-1 py-1 text-center font-semibold">
                    จำนวนเงิน<div className="text-[9px] font-normal italic text-sky-700">Amount</div>
                  </th>
                  <th className="w-[36px] border border-sky-300 bg-sky-200 px-0.5 py-1"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((row, i) => {
                  const q = parseFloat(row.quantity) || 0;
                  const p = parseFloat(row.unitPrice) || 0;
                  const amt = q * p;
                  return (
                    <tr key={i} className="hover:bg-sky-50">
                      <td className="border border-sky-200 p-0">
                        <Select
                          value=""
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v) pickProduct(i, parseInt(v, 10));
                          }}
                          className="h-7 w-full border-0 bg-transparent text-[11px] focus:ring-0"
                        >
                          <option value="">{row.productCode || "—"}</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.code}] {p.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="border border-sky-200 p-0">
                        <Input
                          value={row.lineNo}
                          onChange={(e) => updateItem(i, "lineNo", e.target.value)}
                          placeholder={String(i + 1)}
                          className="h-7 w-full border-0 bg-transparent text-center text-[11px] tabular-nums focus:ring-0"
                        />
                      </td>
                      <td className="border border-sky-200 p-0">
                        <textarea
                          value={row.description}
                          onChange={(e) => {
                            updateItem(i, "description", e.target.value);
                            autoGrow(e.target);
                          }}
                          onKeyDown={(e) => descEnterToNext(e, i)}
                          ref={(el) => {
                            autoGrow(el);
                            descRefs.current[i] = el;
                          }}
                          rows={1}
                          className="block min-h-7 w-full resize-none overflow-hidden border-0 bg-transparent px-3 py-1 text-[12px] leading-[1.3] focus:outline-none focus:ring-0"
                        />
                      </td>
                      <td className="border border-sky-200 p-0">
                        <Input
                          type="number"
                          step="0.001"
                          value={row.quantity}
                          onChange={(e) => updateItem(i, "quantity", e.target.value)}
                          onKeyDown={(e) => fieldEnterToNext(e, unitRefs.current[i])}
                          ref={(el) => {
                            qtyRefs.current[i] = el;
                          }}
                          className="h-7 w-full border-0 bg-transparent text-right text-[12px] tabular-nums focus:ring-0"
                        />
                      </td>
                      <td className="border border-sky-200 p-0">
                        <Input
                          value={row.unit}
                          onChange={(e) => updateItem(i, "unit", e.target.value)}
                          onKeyDown={(e) => fieldEnterToNext(e, priceRefs.current[i])}
                          ref={(el) => {
                            unitRefs.current[i] = el;
                          }}
                          className="h-7 w-full border-0 bg-transparent text-center text-[11px] focus:ring-0"
                        />
                      </td>
                      <td className="border border-sky-200 p-0">
                        <Input
                          type="number"
                          step="0.01"
                          value={row.unitPrice}
                          onChange={(e) => updateItem(i, "unitPrice", e.target.value)}
                          onKeyDown={(e) => fieldEnterToNext(e, descRefs.current[i + 1])}
                          ref={(el) => {
                            priceRefs.current[i] = el;
                          }}
                          className="h-7 w-full border-0 bg-transparent text-right text-[12px] tabular-nums focus:ring-0"
                        />
                      </td>
                      <td className="border border-sky-200 px-1.5 text-right text-[12px] font-semibold tabular-nums">
                        {formatMoney(amt)}
                      </td>
                      <td className="border border-sky-200 p-0 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(i)}
                          className="h-7 w-full text-[10px] text-rose-600 hover:bg-rose-50"
                          title="ลบแถว"
                        >
                          ลบ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* FOOTER */}
          <div className="border-t border-sky-300 bg-sky-100/70 px-3 py-1.5">
            <div className="grid grid-cols-12 items-start gap-3">
              <div className="col-span-7 space-y-1.5">
                <div className="rounded border border-sky-300 bg-white px-2 py-1.5">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col text-[11px] leading-tight">
                      <span className="font-bold">ตัวอักษร(บาท)</span>
                      <span className="italic text-zinc-500">ALPHA (BAHT)</span>
                    </div>
                    <div className="font-bold text-zinc-800">
                      ({bahtText(totals.total)})
                    </div>
                  </div>
                </div>
                <div className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5">
                  <div className="text-[11px] font-bold text-amber-800">
                    หมายเหตุใบวางบิล . . .
                  </div>
                  <textarea
                    value={remark1}
                    onChange={(e) => setRemark1(e.target.value)}
                    rows={2}
                    className="mt-1 w-full rounded border border-amber-200 bg-white px-2 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-amber-400"
                  />
                </div>
                <div>
                  <Lbl>
                    หมายเหตุ2{" "}
                    <span className="text-zinc-400">
                      (หมายเหตุข้อมูลภายใน ไม่พิมพ์ลงเอกสาร)
                    </span>
                  </Lbl>
                  <textarea
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    rows={2}
                    className="w-full rounded border border-zinc-300 bg-white px-2 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-zinc-400"
                  />
                </div>
              </div>

              <div className="col-span-3 space-y-1">
                <SumLine label="รวมจำนวนเงิน / Amount" value={formatMoney(totals.before)} />
                <SumLine
                  label={`ภาษีมูลค่าเพิ่ม / VAT ${vatRate}%`}
                  value={formatMoney(totals.vat)}
                />
                <SumLine label="รวมทั้งสิ้น Total" value={formatMoney(totals.total)} bold />
              </div>

              <div className="col-span-2 space-y-1">
                <SumLine
                  label="รวมค้างชำระ OVERDUE"
                  value={formatMoney(totals.overdue)}
                  className="text-rose-700"
                  bold
                />
                <SumLine
                  label="รวมยอดชำระ PAYMENT"
                  value={formatMoney(totals.paid)}
                  className="text-blue-700"
                  bold
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: payment panel + action buttons */}
        <div className="flex w-72 shrink-0 flex-col gap-2">
          {/* Payment panel */}
          <div className="rounded border border-sky-400 bg-sky-100 p-2 text-[12px]">
            <div className="grid grid-cols-[1fr_auto] items-end gap-x-2 gap-y-1">
              <div>
                <Lbl>วันที่ใบเสร็จรับเงิน</Lbl>
                <Input
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="h-7 bg-white text-center"
                  placeholder="YYYY-MM-DD"
                />
              </div>
              <div className="text-zinc-500">📅</div>
              <div className="col-span-2">
                <Lbl>เลขที่ใบเสร็จรับเงิน</Lbl>
                <Input
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="h-7 bg-white font-mono"
                />
              </div>
              <div>
                <Lbl>จำนวนเงินที่ชำระ</Lbl>
                <Input
                  type="number"
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="h-7 bg-yellow-50 text-right tabular-nums"
                />
              </div>
              <button
                type="button"
                className="h-7 rounded bg-rose-600 px-3 text-xs font-bold text-white shadow hover:bg-rose-700"
              >
                PAY
              </button>
            </div>

            <div className="mt-2">
              <div className="text-[11px] font-bold text-blue-900">
                วิธีการชำระเงิน
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
                {PAY_METHODS.map((m) => (
                  <label key={m} className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === m}
                      onChange={() => setPaymentMethod(m)}
                    />
                    {m === "Not Yet" ? "Not Yet Payment Type" : m}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-2">
              <Lbl>REMARK</Lbl>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                rows={2}
                className="w-full rounded border border-sky-300 bg-white px-2 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-sky-400"
              />
            </div>
          </div>

          {/* Action buttons */}
          <button
            type="button"
            onClick={onSubmit}
            disabled={pending}
            title="บันทึกทับ"
            className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-lime-600 bg-lime-500 px-2 text-sm font-bold italic text-white shadow-sm transition active:translate-y-px hover:bg-lime-600 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>Save บันทึกทับ</span>
          </button>

          <button
            type="button"
            onClick={addRow}
            title="เพิ่มแถวรายการในตาราง"
            className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-zinc-500 bg-gradient-to-b from-zinc-200 to-zinc-300 px-2 text-sm font-semibold text-zinc-800 shadow-sm transition active:translate-y-px hover:from-zinc-300 hover:to-zinc-400"
          >
            <Plus className="h-4 w-4" />
            <span>เพิ่มแถวรายการ</span>
          </button>

          <button
            type="button"
            disabled
            title="ฟีเจอร์เลือกใบกำกับภาษี (กำลังพัฒนา)"
            className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-cyan-700 bg-gradient-to-b from-cyan-400 to-cyan-600 px-2 text-sm font-bold italic text-white shadow-sm disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            <span>เลือกใบกำกับภาษี</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (mode === "new" || !initial.id) {
                setError("กรุณาบันทึกก่อนพิมพ์");
                return;
              }
              setPrintOpen(true);
            }}
            disabled={mode === "new"}
            title={
              mode === "new"
                ? "กรุณาบันทึกก่อนพิมพ์"
                : "เลือกแบบฟอร์มเพื่อพิมพ์"
            }
            className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-zinc-700 bg-gradient-to-b from-zinc-500 to-zinc-700 px-2 text-sm font-bold italic text-white shadow-sm transition active:translate-y-px hover:from-zinc-600 hover:to-zinc-800 disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์กระดาษ A4</span>
          </button>

          <button
            type="button"
            onClick={() => router.back()}
            className="flex h-11 items-center justify-center gap-1.5 rounded-md border border-blue-800 bg-gradient-to-b from-blue-700 to-blue-900 px-2 text-base font-bold italic text-white shadow-sm transition active:translate-y-px hover:from-blue-800 hover:to-blue-950"
          >
            <X className="h-4 w-4" />
            <span>ESC ออก</span>
          </button>
        </div>
      </div>

      {printOpen && initial.id && (
        <BillingFormPrintPickerDialog
          docNo={initial.docNo ?? docNo}
          id={initial.id}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </>
  );
}

function Lbl({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-0.5 block text-[10.5px] font-medium text-sky-900/80">
      {children}
    </label>
  );
}

function SumLine({
  label,
  value,
  bold,
  className = "",
}: {
  label: string;
  value: string;
  bold?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="flex-1 text-[11px] text-zinc-700">{label}</span>
      <span
        className={`tabular-nums rounded border border-sky-300 bg-white px-2 py-0.5 text-right ${
          bold ? "font-bold" : ""
        }`}
        style={{ minWidth: "5.5rem" }}
      >
        {value}
      </span>
    </div>
  );
}
