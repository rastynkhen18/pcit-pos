"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pageCount = Math.ceil(total / pageSize);
  if (pageCount <= 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 print:hidden" aria-label="Pagination">
      <p className="text-sm text-muted-foreground">Showing <span className="font-medium text-foreground">{start}–{end}</span> of {total}</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft aria-hidden="true" />Previous
        </Button>
        <span className="min-w-16 text-center text-sm text-muted-foreground">Page {page} of {pageCount}</span>
        <Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>
          Next<ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export { Pagination };
