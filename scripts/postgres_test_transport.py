"""Local-only SQL transport for owned PostgreSQL tests; never accepts a remote URL."""
import os,re
from pathlib import Path


def psql_command(name, database):
    if not re.fullmatch(r'sb-holds-test-[a-f0-9]{10}', name):
        raise ValueError('Not an owned test instance')
    if not re.fullmatch(r'[a-z][a-z0-9_]*', database):
        raise ValueError('Invalid test database')
    binary = os.environ.get('SALESBEYOND_PG_NATIVE_BIN')
    if binary:
        socket = Path(os.environ['SALESBEYOND_PG_NATIVE_SOCKET']).resolve()
        if socket.parent.parent != Path('/tmp') or not socket.parent.name.startswith(name+'-'):
            raise ValueError('Native socket must belong to this temporary test instance')
        return [str(Path(binary).resolve()/'psql'), '-h', str(socket), '-p', '56417',
                '-X','-qAt','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1']
    return ['docker','exec','-i',name,'psql','-X','-qAt','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1']
