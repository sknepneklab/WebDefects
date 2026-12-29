# The engine alone. It needs only a C++17 compiler and no library.
# The same file builds it natively and, through emcmake, for WebAssembly.

cmake_minimum_required(VERSION 3.16)
project(WebDefects CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/engine/src)
add_library(webdefects STATIC ${SRC}/mesh.cpp ${SRC}/hands.cpp ${SRC}/field.cpp ${SRC}/lattice.cpp)
target_include_directories(webdefects PUBLIC ${SRC})
target_compile_options(webdefects PUBLIC -Wall -Wextra $<$<CONFIG:Release>:-O3> -fno-math-errno)

if(EMSCRIPTEN)
  target_compile_options(webdefects PUBLIC -fwasm-exceptions -msimd128)
  target_link_options(webdefects PUBLIC -fwasm-exceptions -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB)
endif()

enable_testing()
add_executable(engine_tests engine/tests/test_engine.cpp)
target_link_libraries(engine_tests webdefects)
add_test(NAME engine COMMAND engine_tests)

if(EMSCRIPTEN)
  target_link_options(engine_tests PRIVATE -sEXIT_RUNTIME=1)
  # The module for the web page: webdefects.mjs and webdefects.wasm
  add_executable(webdefects_module engine/bindings/bindings.cpp)
  set_target_properties(webdefects_module PROPERTIES OUTPUT_NAME webdefects SUFFIX .mjs)
  target_link_libraries(webdefects_module webdefects embind)
  target_link_options(webdefects_module PRIVATE
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createWebDefects -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
endif()
