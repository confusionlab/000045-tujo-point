import Darwin
import Foundation

final class ProcessController {
    func anyAlive(in pids: Set<pid_t>) -> Bool {
        !alivePIDs(in: pids).isEmpty
    }

    func alivePIDs(in pids: Set<pid_t>) -> Set<pid_t> {
        Set(pids.filter(isAlive))
    }

    private func isAlive(_ pid: pid_t) -> Bool {
        if kill(pid, 0) == 0 {
            return true
        }
        return errno == EPERM
    }
}
