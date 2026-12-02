#!/usr/bin/env python3
"""Бесплатный показ: не больше 20 строк данных. Полный архив без этого предела продаётся отдельно."""

import csv
import sys

CAP = 20
CARD = "https://plati.market/itm/6475161"


def filled(path):
    with open(path, newline="", encoding="utf-8") as handle:
        for row in csv.reader(handle):
            if any(cell.strip() for cell in row):
                yield row


def main():
    if len(sys.argv) != 3:
        sys.exit("python3 demo.py first.csv second.csv")
    first = list(filled(sys.argv[1]))
    second = list(filled(sys.argv[2]))
    if not first:
        sys.exit("первый файл пуст")
    header = first[0]
    body = first[1:]
    if second and second[0] == header:
        body.extend(second[1:])
    else:
        body.extend(second)
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(header)
    seen = set()
    kept = 0
    for row in body:
        key = tuple(row)
        if key in seen:
            continue
        seen.add(key)
        writer.writerow(row)
        kept += 1
        if kept >= CAP:
            print("показаны первые 20 строк; полный архив: " + CARD, file=sys.stderr)
            return


if __name__ == "__main__":
    main()
