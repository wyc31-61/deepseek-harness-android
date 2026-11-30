package com.deepseek.dsh;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Small root shell helper. All calls block, so they must run off the UI thread. */
public final class RootShell {
    public static final class Result {
        public final int code;
        public final String stdout;
        public final String stderr;

        Result(int code, String stdout, String stderr) {
            this.code = code;
            this.stdout = stdout;
            this.stderr = stderr;
        }
    }

    private static final int MAX_OUTPUT = 8 * 1024 * 1024;

    private RootShell() {}

    public static Result exec(String command) {
        return exec(command, 180);
    }

    public static Result exec(String command, int timeoutSeconds) {
        Process process = null;
        try {
            ProcessBuilder pb = new ProcessBuilder("su", "-c", command);
            pb.redirectErrorStream(false);
            process = pb.start();
            final Process p = process;
            final ByteArrayOutputStream out = new ByteArrayOutputStream();
            final ByteArrayOutputStream err = new ByteArrayOutputStream();

            Thread tOut = new Thread(() -> copy(p.getInputStream(), out));
            Thread tErr = new Thread(() -> copy(p.getErrorStream(), err));
            tOut.start();
            tErr.start();

            boolean done = false;
            long deadline = System.currentTimeMillis() + Math.max(1, timeoutSeconds) * 1000L;
            while (System.currentTimeMillis() < deadline) {
                try {
                    process.exitValue();
                    done = true;
                    break;
                } catch (IllegalThreadStateException running) {
                    try { Thread.sleep(100); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
            if (!done) {
                process.destroy();
                tOut.join(1500);
                tErr.join(1500);
                return new Result(124, utf8(out), utf8(err) + "\n命令超时（" + timeoutSeconds + "s）");
            }
            tOut.join(3000);
            tErr.join(3000);
            return new Result(process.exitValue(), utf8(out), utf8(err));
        } catch (Exception e) {
            return new Result(-1, "", "无法执行 root 命令：" + e.getMessage());
        } finally {
            if (process != null) {
                try { process.destroy(); } catch (Exception ignored) {}
            }
        }
    }

    private static void copy(InputStream in, ByteArrayOutputStream out) {
        byte[] buf = new byte[8192];
        int n;
        try {
            while ((n = in.read(buf)) > 0) {
                synchronized (out) {
                    if (out.size() < MAX_OUTPUT) {
                        out.write(buf, 0, Math.min(n, MAX_OUTPUT - out.size()));
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            try { in.close(); } catch (Exception ignored) {}
        }
    }

    private static String utf8(ByteArrayOutputStream out) {
        synchronized (out) {
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
