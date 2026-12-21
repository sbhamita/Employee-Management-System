require('dotenv').config();

const readline = require('readline');
const authService = require('../services/authService');
const { pool } = require('../config/database');

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Set ADMIN_PASSWORD in the environment when input is not interactive.'));
      return;
    }

    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    let value = '';

    const onData = (chunk) => {
      const text = chunk.toString('utf8');

      if (text === '\u0003') {
        process.stdin.setRawMode(false);
        process.stdin.removeListener('data', onData);
        process.exit(1);
      }

      if (text === '\r' || text === '\n') {
        process.stdin.setRawMode(false);
        process.stdin.removeListener('data', onData);
        process.stdin.pause();
        process.stdout.write('\n');
        resolve(value);
        return;
      }

      if (text === '\u007f' || text === '\b') {
        value = value.slice(0, -1);
        return;
      }

      value += text;
    };

    process.stdin.on('data', onData);
  });
}

async function fromEnvOrPrompt(envValue, label, { hidden = false } = {}) {
  if (envValue) {
    return envValue;
  }

  if (!process.stdin.isTTY) {
    throw new Error(`Set ${label} or run npm run admin:create in a terminal.`);
  }

  return hidden ? askHidden(`${label}: `) : ask(`${label}: `);
}

async function main() {
  const name = await fromEnvOrPrompt(process.env.ADMIN_NAME, 'ADMIN_NAME');
  const email = await fromEnvOrPrompt(process.env.ADMIN_EMAIL, 'ADMIN_EMAIL');
  const password = await fromEnvOrPrompt(process.env.ADMIN_PASSWORD, 'ADMIN_PASSWORD', { hidden: true });
  const role = (await fromEnvOrPrompt(process.env.ADMIN_ROLE, 'ADMIN_ROLE')) || 'super_admin';

  const admin = await authService.createAdmin({ name, email, password, role });
  console.log(`Created ${admin.role} account for ${admin.email}. The password was not printed.`);
}

main()
  .catch((error) => {
    if (error.code === 'ADMIN_EXISTS') {
      console.log(error.message);
      process.exitCode = 0;
      return;
    }

    console.error(error.message || 'The admin account could not be created.');
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch (error) {
      console.error(`MySQL pool did not close cleanly: ${error.message}`);
    }
  });
