-- Prints the folders in which the self-test looks for builds. Does not start PoB.
-- Argument: the folder that counts as the PoB folder.
local selftest = dofile(host.scriptDir .. "/../../engine/lua/selftest.lua")
io.stdout:write(require("dkjson").encode(selftest.findBuildDirs((...))))
