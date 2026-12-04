"use client";

import toast from "react-hot-toast";

export function showClassActivityToast(message: string, actorName: string) {
  toast.success(
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9F0712]">
        Class added
      </span>
      <span className="text-xs text-gray-600">
        Added by <strong className="font-bold text-gray-900">{actorName}</strong>
      </span>
      <span className="text-sm font-medium leading-5 text-gray-800">
        {message}
      </span>
    </div>,
    {
      duration: 4000,
      position: "top-right",
      style: {
        maxWidth: "min(420px, calc(100vw - 32px))",
        border: "1px solid #e5e7eb",
        borderRadius: "14px",
        padding: "14px 16px",
        background: "#ffffff",
        boxShadow: "0 16px 40px rgba(17, 24, 39, 0.16)",
      },
      iconTheme: { primary: "#9F0712", secondary: "#ffffff" },
    },
  );
}
