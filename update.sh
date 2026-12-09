#!/bin/sh

# BDSX-X update; stop the server of this folder first.
#   1. It takes the newest version of the project from the repository this folder was
#      cloned from (git pull).
#   2. It runs "npm i". That installs the npm packages and, when the project now asks for
#      other versions, Bedrock Dedicated Server and the BDSX core.
#   3. It says what changed.
# Worlds, server.properties, the allow list and permissions.json are kept.
#
# Usage:  update.sh [--no-pull]
#         --no-pull  leaves step 1 out. bdsx.sh calls it this way, so that starting the
#                    server never moves the project to another version.
#
#   BDSX_UPDATE_NOTES  the page that the last line points to

# what bedrock_server/installinfo.json says is installed: "<server version>/<core version>"
read_installed() {
    node -p "try{var i=require('./bedrock_server/installinfo.json');(i.bdsVersion||'-')+'/'+(i.bdsxCoreVersion||'-')}catch(e){'-/-'}" 2>/dev/null || echo "-/-"
}

# one line of the summary: <name> <version before> <version now>
report() {
    if [ "$3" = "-" ]; then
        return
    elif [ "$2" = "$3" ]; then
        echo "[update]   $1: $3, as before"
    elif [ "$2" = "-" ]; then
        echo "[update]   $1: $3 installed"
        changed=1
    else
        echo "[update]   $1: $2 -> $3"
        changed=1
    fi
}

# git pull can replace this file while the shell is still reading it. Everything is inside
# this function, which the shell has read completely before it runs it.
main() {
    notes=${BDSX_UPDATE_NOTES:-https://github.com/TAKUANf/bdsx-x/releases}
    SCRIPT=$(readlink -f "$0")
    cd "$(dirname "$SCRIPT")" || return 1

    pull=yes
    if [ "$1" = "--no-pull" ]; then pull=no; fi

    if ! [ -x "$(command -v npm)" ]; then
        echo 'Error: bdsx requires npm. Please install node.js first' >&2
        return 1
    fi

    # step 1: the project
    old_rev=
    if [ "$pull" = yes ]; then
        if [ ! -e .git ]; then
            echo "[update] This folder has no git history: it was installed as a zip. The project files"
            echo "[update] cannot be updated here and stay as they are."
            echo "[update] For a newer project, install git, clone the project into a new folder and"
            echo "[update] move your worlds, settings and code there."
            pull=skipped
        elif ! [ -x "$(command -v git)" ]; then
            echo "[update] git was not found, so the project files stay as they are."
            echo "[update] Install git and run update.sh again."
            pull=skipped
        elif ! git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
            echo "[update] This folder does not follow a branch of a repository (git has no upstream for"
            echo "[update] it), so there is nothing to pull and the project files stay as they are."
            pull=skipped
        else
            old_rev=$(git rev-parse --short HEAD 2>/dev/null)
            # npm writes package-lock.json again on some of its versions. Nobody edits that file by
            # hand, so when package.json is untouched, the project's copy comes back and cannot
            # stop the pull.
            if git diff --quiet -- package.json >/dev/null 2>&1 && ! git diff --quiet -- package-lock.json >/dev/null 2>&1; then
                git checkout -- package-lock.json >/dev/null 2>&1
                echo "[update] package-lock.json had been rewritten by npm; the project's copy is back."
            fi
            echo "[update] Step 1 of 2: the newest version of the project (git pull)"
            if ! git pull --ff-only; then
                echo
                echo "[update] git pull did not work, so nothing was updated. Git says why in the lines above."
                echo "[update] The usual cases:"
                echo "[update]   - No connection to the repository: try again later."
                echo "[update]   - \"Your local changes ... would be overwritten\": you changed a file that the"
                echo "[update]     update changes too. Run \"git stash\", then update.sh again, then"
                echo "[update]     \"git stash pop\" to get your changes back."
                echo "[update]   - \"Not possible to fast-forward\": this folder has commits of its own. Bring the"
                echo "[update]     update in yourself with \"git pull --no-rebase\" or \"git pull --rebase\"."
                echo "[update] To install only what this folder asks for now, run: ./update.sh --no-pull"
                return 1
            fi
            pull=done
        fi
    fi

    # step 2: npm packages, the server, the core
    old=$(read_installed)
    if [ "$pull" = no ]; then
        echo "> npm i --unsafe-perm"
        npm i --unsafe-perm
        return $?
    fi
    echo "[update] Step 2 of 2: npm i (npm packages, Bedrock Dedicated Server, BDSX core)"
    if [ "$pull" = done ]; then
        # the project was just pulled; the installer need not ask the repository again
        BDSX_SKIP_GIT_CHECK=true npm i --unsafe-perm
    else
        npm i --unsafe-perm
    fi
    res=$?
    if [ $res -ne 0 ]; then
        echo
        echo "[update] The update did not finish (npm i ended with $res)."
        echo "[update] After fixing what it reported, run update.sh again."
        return $res
    fi

    # step 3: what changed
    new=$(read_installed)
    changed=
    echo
    echo "[update] Done."
    if [ "$pull" = skipped ]; then
        echo "[update]   Project: NOT updated, see the note above"
    else
        new_rev=$(git rev-parse --short HEAD 2>/dev/null)
        if [ "$old_rev" = "$new_rev" ]; then
            echo "[update]   Project: it already was the newest version ($new_rev)"
        else
            echo "[update]   Project: $old_rev -> $new_rev"
            changed=1
        fi
    fi
    report "Bedrock Dedicated Server" "${old%%/*}" "${new%%/*}"
    report "BDSX core" "${old##*/}" "${new##*/}"
    if [ -n "$changed" ]; then echo "[update] What is new: $notes"; fi
    echo "[update] Start the server with ./bdsx.sh."
    return 0
}

main "$@"; exit $?
