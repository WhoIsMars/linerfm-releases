"""Extract only publish dates and watch seconds from LinerFM's Shorts Studio CSV ZIP."""
import csv
import json
import re
import sys
import zipfile
from datetime import datetime
from pathlib import Path


def main():
    report, target = map(Path, sys.argv[1:3])
    with zipfile.ZipFile(report) as z:
        def read(name):
            return list(csv.DictReader(z.read(name).decode("utf-8-sig").splitlines()))
        months = {m: i for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(), 1)}
        series = []
        for row in read("Dati della tabella.csv"):
            when = re.fullmatch(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", row["Ora pubblicazione video"].strip())
            duration = re.fullmatch(r"(\d+):(\d{2}):(\d{2})",row["Durata di visualizzazione media"].strip())
            if not (when and duration and when[1] in months and int(row["Visualizzazioni"] or "0") > 0):
                continue
            date = datetime(int(when[3]), months[when[1]], int(when[2])).date().isoformat()
            seconds = int(duration[1])*3600 + int(duration[2])*60 + int(duration[3])
            if seconds > 0: series.append({"day": date, "seconds": seconds})
        dates = [row["Data"] for row in read("Totali.csv") if re.fullmatch(r"\d{4}-\d{2}-\d{2}",row["Data"])]
    if not series or not dates: raise SystemExit("No usable Shorts watch-time rows in the selected export")
    output = {"from": min(dates), "through": max(dates), "posts": series}
    temp = target.with_suffix(".tmp")
    temp.write_text(json.dumps(output)); temp.replace(target)
    print(f"{len(series)} measured Shorts; reporting period {output['from']} to {output['through']}")


if __name__ == "__main__":
    main()
