#!/usr/bin/env bash
# Runs every leg of 9.3: two projects x two upstream sets x two runtimes.
P=${PROOF_DIR:?set PROOF_DIR to the directory holding the tarballs and project copies}
R=${RELKIT_REPO:?set RELKIT_REPO to the RelKit checkout that ran scripts/upstream-agents.ts select}
cp "$R/package.json" "$P/relkit-package.json"
for set in lower newest; do cp "$R/test-results/upstream-agents/$set.json" "$P/upstream-$set.json"; done
run_id=$(date +%H%M%S)
port=4800
for project in ${PROJECTS:-created commerce}; do
  for set in lower newest; do
    dir=$P/$project
    (cd $dir && bun $P/prepare.ts $set && rm -rf node_modules bun.lock && bun install >/dev/null 2>&1 && bun pg-setup.ts && echo "== $project $set check" && bun ./node_modules/.bin/relkit check 2>&1 | tail -4) 
    envfile=""; [ $project = commerce ] && envfile=$P/commerce.env
    for rt in bun node; do
      port=$((port+1))
      label=$project-$set-$rt
      [ $project = created ] && rm -rf $dir/.relkit/state
      $P/run.sh $dir $rt $port $label "$(bash $P/spec-$project.sh $run_id-$set-$rt)" $envfile > $P/sweep-$label.txt 2>&1
      grep -E '^(==|waiting|resumed|error|server)|RELKIT_DEP' $P/sweep-$label.txt | cut -c1-220
    done
  done
done
