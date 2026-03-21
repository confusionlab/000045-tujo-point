import Darwin
import Foundation

final class ProcessController {
    @discardableResult
    func stopProcesses(_ pids: Set<pid_t>) -> Set<pid_t> {
        send(signal: SIGSTOP, to: pids)
    }

    @discardableResult
    func resumeProcesses(_ pids: Set<pid_t>) -> Set<pid_t> {
        send(signal: SIGCONT, to: pids)
    }

    func anyAlive(in pids: Set<pid_t>) -> Bool {
        !alivePIDs(in: pids).isEmpty
    }

    func alivePIDs(in pids: Set<pid_t>) -> Set<pid_t> {
        Set(pids.filter(isAlive))
    }

    private func send(signal: Int32, to pids: Set<pid_t>) -> Set<pid_t> {
        var successful: Set<pid_t> = []
        for pid in pids {
            if kill(pid, signal) == 0 {
                successful.insert(pid)
            } else {
                Logger.log(
                    "process_signal_failed",
                    fields: [
                        "pid": String(pid),
                        "signal": String(signal),
                        "errno": String(errno)
                    ]
                )
            }
        }
        return successful
    }

    private func isAlive(_ pid: pid_t) -> Bool {
        if kill(pid, 0) == 0 {
            return true
        }
        return errno == EPERM
    }
}
