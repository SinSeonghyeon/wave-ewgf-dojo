const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {buildSite} = require('../../tools/build-site');

async function withTestSite(run) {
  const temp = fs.realpathSync(os.tmpdir());
  const fixture = fs.mkdtempSync(path.join(temp, 'mishima-dojo-build-'));
  try {
    const {output} = buildSite(path.join(fixture, '_site'));
    return await run(output);
  } finally {
    if (path.dirname(fixture)!==temp || fs.realpathSync(fixture)!==fixture)
      throw new Error('Refusing to remove redirected test fixture: '+fixture);
    fs.rmSync(fixture, {recursive:true, force:true, maxRetries:4, retryDelay:100});
  }
}

module.exports = {withTestSite};
