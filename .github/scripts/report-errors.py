# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

# Gives the errors of a failed build as annotations of the run, read by .github/workflows/build.yml:
# the failing tests of the surefire reports, then the lines of $RUNNER_TEMP/build.log that tell
# what failed.

import glob, os, re
import xml.etree.ElementTree as ET

def escape(text, property=False):
    text = text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    return text.replace(":", "%3A").replace(",", "%2C") if property else text

def annotate(title, message):
    print(f"::error title={escape(title, True)}::{escape(message[:20000])}")

def clip(text, length):
    """the start and the end of a long text: an assertion's message ends with what it expected"""
    return text if len(text) <= length else text[:length // 3] + "\n[...]\n" + text[-2 * length // 3:]

# a step gives at most 10 error annotations: up to 8 failing tests, then the log
problems = []
for report in sorted(glob.glob("*/target/surefire-reports/TEST-*.xml")):
    for case in ET.parse(report).getroot().iter("testcase"):
        for problem in case.findall("failure") + case.findall("error"):
            message = (problem.get("message") or "").strip()
            trace = (problem.text or "").strip()
            problems.append((f"{case.get('classname')}.{case.get('name')}", clip(message, 4000) + "\n\n" + trace[:3000]))
for title, detail in problems[:8]:
    annotate(title, detail)
if len(problems) > 8:
    print(f"{len(problems) - 8} more failing tests are in the test reports")

# the lines of the log that tell what failed, not the pages some tests print
log = os.path.join(os.environ["RUNNER_TEMP"], "build.log")
if os.path.exists(log):
    wanted = re.compile(r"^\[ERROR\]|error TS\d+|^\s*(FAIL|×|✗)\s|Tests run:.*(Failures|Errors): [1-9]|npm ERR!|ERR_|Error: ")
    lines = []
    for line in open(log, encoding="utf-8", errors="replace"):
        line = re.sub(r"\x1b\[[0-9;]*m", "", line.rstrip())
        if wanted.search(line):
            lines.append(line[:300])
    annotate("The errors in the log", "\n".join(lines[:150]) or "no line of the log matches")
