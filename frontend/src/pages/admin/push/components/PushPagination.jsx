import React from 'react';
import { ChevronLeft, ChevronRight, Settings } from 'lucide-react';

const PushPagination = ({
  page = 1,
  totalPages = 1,
  pageSize = 15,
  pageSizeOptions = [10, 15, 25, 50],
  total = 0,
  shownCount = 0,
  onPageChange,
  onPageSizeChange,
}) => {
  const safeTotalPages = Math.max(1, totalPages || 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500">
          <span className="font-medium text-gray-700">{shownCount}</span> of{' '}
          <span className="font-medium text-gray-700">{(total ?? 0).toLocaleString()}</span>
        </span>
        {onPageSizeChange && (
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
              <Settings className="h-3 w-3" />
            </span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-1.5 py-1 border border-gray-300 rounded-lg text-[10px] bg-white focus:ring-2 focus:ring-orange-500 focus:border-transparent cursor-pointer hover:border-orange-400 transition"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] text-gray-400">
          Page {page} of {safeTotalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
          disabled={page >= safeTotalPages}
          className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export default PushPagination;
