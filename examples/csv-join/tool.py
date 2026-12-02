#!/usr/bin/env python3
import csv
import os
import sys

def read_non_empty_row(reader):
    """Return the next non‑empty row from reader, or None if EOF."""
    for row in reader:
        if any(cell.strip() for cell in row):
            return row
    return None

def main():
    if len(sys.argv) < 2:
        sys.exit("Usage: python3 tool.py file1.csv [file2.csv]")

    limit_env = os.getenv("OLIVIA_LIMIT")
    limit = int(limit_env) if limit_env and limit_env.isdigit() else None

    seen = set()
    rows_written = 0

    writer = csv.writer(sys.stdout, lineterminator="\n")

    # Process first file
    with open(sys.argv[1], newline="", encoding="utf-8") as f1:
        reader1 = csv.reader(f1)
        header = read_non_empty_row(reader1)
        if header is None:
            sys.exit("First file is empty or contains only blank lines.")
        writer.writerow(header)
        for row in reader1:
            if not any(cell.strip() for cell in row):
                continue
            key = tuple(row)
            if key in seen:
                continue
            seen.add(key)
            writer.writerow(row)
            rows_written += 1
            if limit is not None and rows_written >= limit:
                return

    # Process second file if provided
    if len(sys.argv) > 2:
        with open(sys.argv[2], newline="", encoding="utf-8") as f2:
            reader2 = csv.reader(f2)
            first_row = read_non_empty_row(reader2)
            if first_row is None:
                return
            # Skip header if it matches the first file's header
            if first_row == header:
                pass
            else:
                key = tuple(first_row)
                if key not in seen:
                    seen.add(key)
                    writer.writerow(first_row)
                    rows_written += 1
                    if limit is not None and rows_written >= limit:
                        return
            for row in reader2:
                if not any(cell.strip() for cell in row):
                    continue
                key = tuple(row)
                if key in seen:
                    continue
                seen.add(key)
                writer.writerow(row)
                rows_written += 1
                if limit is not None and rows_written >= limit:
                    return

if __name__ == "__main__":
    main()
