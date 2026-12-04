#!/bin/bash
#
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
#
# Builds our copy of Wicket with Wicket Islands and installs it into the local Maven repository
# under the version demo-islands builds against, wicket.islands.version of the root pom: the
# Wicket modules the project uses and wicket-islands, without their tests. The version is set in a
# clone only, never committed, and no other build of Wicket installs it, so no build of another
# Wicket branch replaces these jars.
#
#   demo-islands/install-wicket.sh [<repository or folder> [<branch or tag>]]
#
# By default the branch islands-11.x of apache/wicket; a folder, such as a local clone of Wicket,
# gives the branch as committed there. Nothing is built when the repository holds that version
# from the same commit already. Maven runs with $MAVEN_ARGS, as every mvn: give it
# -Dmaven.repo.local=<folder> to install elsewhere.

set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SOURCE=${1:-${WICKET_REPOSITORY:-https://github.com/apache/wicket.git}}
REF=${2:-${WICKET_REF:-islands-11.x}}
VERSION=$(sed -n 's:.*<wicket.islands.version>\(.*\)</wicket.islands.version>.*:\1:p' "$ROOT/pom.xml")
# the modules the project uses, and wicket-islands; --also-make adds those they need
MODULES=wicket-core,wicket-extensions,wicket-tester,wicket-native-websocket/wicket-native-websocket-core,wicket-native-websocket/wicket-native-websocket-javax,wicket-native-websocket/wicket-native-websocket-tester,wicket-experimental/wicket-islands

if [ -z "$VERSION" ]; then
	echo "install-wicket.sh: no wicket.islands.version in $ROOT/pom.xml" >&2
	exit 1
fi

if [ -d "$SOURCE" ]; then
	COMMIT=$(git -C "$SOURCE" rev-parse --verify --quiet "refs/heads/$REF^{commit}" ||
		git -C "$SOURCE" rev-parse --verify "refs/tags/$REF^{commit}")
else
	COMMIT=$(git ls-remote "$SOURCE" "refs/heads/$REF" "refs/tags/$REF^{}" "refs/tags/$REF" |
		head -n 1 | cut -f 1)
fi
if [ -z "$COMMIT" ]; then
	echo "install-wicket.sh: $SOURCE has no branch or tag $REF" >&2
	exit 1
fi

REPOSITORY=$(mvn -q -N -f "$ROOT/pom.xml" help:evaluate -Dexpression=settings.localRepository -DforceStdout)
BUILT="$REPOSITORY/.wicket-islands-built-$VERSION"
if [ "$(cat "$BUILT" 2> /dev/null)" = "$COMMIT $VERSION" ] &&
	[ -f "$REPOSITORY/org/apache/wicket/wicket-core/$VERSION/wicket-core-$VERSION.jar" ]; then
	echo "Wicket $VERSION is installed from $REF ($COMMIT) already"
	exit 0
fi

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
if [ -d "$SOURCE" ]; then
	git clone --quiet --shared --branch "$REF" "$SOURCE" "$WORK/wicket"
else
	git clone --quiet --depth 1 --branch "$REF" "$SOURCE" "$WORK/wicket"
fi
cd "$WORK/wicket"
if [ "$(git rev-parse HEAD)" != "$COMMIT" ]; then
	echo "install-wicket.sh: $REF moved while it was cloned, run again" >&2
	exit 1
fi

# our version, in every pom of the clone
OLD=$(mvn -q -N help:evaluate -Dexpression=project.version -DforceStdout)
find . -name pom.xml -not -path '*/node_modules/*' \
	-exec sed -i "s|<version>$OLD</version>|<version>$VERSION</version>|" {} +

mvn install -DskipTests --also-make --projects "$MODULES" \
	-Dmaven.javadoc.skip=true -Dmaven.source.skip=true -Djacoco.skip=true -Djapicmp.skip=true \
	-Drat.skip=true

echo "$COMMIT $VERSION" > "$BUILT"
echo "Installed Wicket $VERSION from $REF ($COMMIT) into $REPOSITORY"
