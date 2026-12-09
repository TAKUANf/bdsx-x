#!/bin/sh
cwd=$(pwd)
SCRIPT=$(readlink -f "$0")
cd "$(dirname "$SCRIPT")" || exit 1
server_exit=0

# check wine
if [ -x "$(command -v wine)" ]; then
  WINE=wine
elif [ -x "$(command -v wine64)" ]; then
  WINE=wine64
else
  echo 'Error: bdsx requires wine. Please install wine first' >&2
  exit 1
fi

# enable linux executables on wine
k='HKLM\System\CurrentControlSet\Control\Session Manager\Environment'
pathext_orig=$( $WINE reg query "$k" /v PATHEXT | tr -d '\r' | awk '/^  /{ print $3 }' )
echo "$pathext_orig" | grep -qE '(^|;)\.(;|$)' || $WINE reg add "$k" /v PATHEXT /f /d "${pathext_orig};."

# check modules
if [ ! -d "./node_modules" ]; then ./update.sh --no-pull || exit $?; fi

if [ ! -f "./bedrock_server/bedrock_server.exe" ]; then ./update.sh --no-pull || exit $?; fi

# remove junk
rm ./bedrock_server/bdsx_shell_data.ini >/dev/null 2>/dev/null

# loop begin
while :; do

# shellprepare
npm run -s shellprepare
exitcode=$?
if [ $exitcode -eq 2 ]; then
  rm -rf ./node_modules
  ./update.sh --no-pull || exit $?
  continue
elif [ $exitcode -ne 1 ]; then
  break
fi

# launch
cd bedrock_server || exit 1
WINEDLLOVERRIDES="VCRUNTIME140_1=n,b" WINEDEBUG=fixme-all "$WINE" ./bedrock_server.exe ..
server_exit=$?
echo "exit=$server_exit" >>bdsx_shell_data.ini
cd .. || exit 1

# loop end
done

cd "$cwd" || exit 1
if [ "$exitcode" -ne 0 ]; then exit "$exitcode"; fi
exit "$server_exit"
