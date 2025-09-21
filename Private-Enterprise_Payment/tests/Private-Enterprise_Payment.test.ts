import { describe, it, expect, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

// Mock Clarinet client - replace with your actual Clarinet setup
const clarinet = {
  deployContract: () => {},
  callReadOnlyFn: () => {},
  callPublicFn: () => {},
};

// Test accounts
const accounts = {
  deployer: 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM',
  alice: 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5',
  bob: 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG',
  admin: 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC'
};

describe('Private Enterprise Payment Network', () => {
  let contractName = 'payment-network';

  beforeEach(async () => {
    // Deploy contract before each test
    await clarinet.deployContract(contractName, 'contracts/Private-Enterprise_Payment.clar', accounts.deployer);
  });

  describe('Contract Initialization', () => {
    it('should initialize with correct default values', async () => {
      const contractInfo = await clarinet.callReadOnlyFn(
        contractName,
        'get-contract-info',
        [],
        accounts.deployer
      );
      
      expect(contractInfo.result).toEqual(
        Cl.tuple({
          'active': Cl.bool(true),
          'total-supply': Cl.uint(0),
          'transaction-count': Cl.uint(0),
          'owner': Cl.principal(accounts.deployer)
        })
      );
    });

    it('should set deployer as admin', async () => {
      const isAdmin = await clarinet.callReadOnlyFn(
        contractName,
        'is-admin',
        [Cl.principal(accounts.deployer)],
        accounts.deployer
      );
      
      expect(isAdmin.result).toEqual(Cl.bool(true));
    });
  });

  describe('Account Management', () => {
    it('should create account with initial balance', async () => {
      const createAccount = await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.alice), Cl.uint(1000)],
        accounts.deployer
      );
      
      expect(createAccount.result).toEqual(Cl.ok(Cl.bool(true)));
      
      const balance = await clarinet.callReadOnlyFn(
        contractName,
        'get-balance',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      
      expect(balance.result).toEqual(Cl.uint(1000));
    });

    it('should prevent non-admin from creating accounts', async () => {
      const createAccount = await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.bob), Cl.uint(500)],
        accounts.alice
      );
      
      expect(createAccount.result).toEqual(Cl.err(Cl.uint(100))); // ERR_UNAUTHORIZED
    });

    it('should freeze and unfreeze accounts', async () => {
      // Create account first
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.alice), Cl.uint(1000)],
        accounts.deployer
      );
      
      // Freeze account
      const freezeResult = await clarinet.callPublicFn(
        contractName,
        'freeze-account',
        [Cl.principal(accounts.alice)],
        accounts.deployer
      );
      
      expect(freezeResult.result).toEqual(Cl.ok(Cl.bool(true)));
      
      const isActive = await clarinet.callReadOnlyFn(
        contractName,
        'is-account-active',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      
      expect(isActive.result).toEqual(Cl.bool(false));
      
      // Unfreeze account
      const unfreezeResult = await clarinet.callPublicFn(
        contractName,
        'unfreeze-account',
        [Cl.principal(accounts.alice)],
        accounts.deployer
      );
      
      expect(unfreezeResult.result).toEqual(Cl.ok(Cl.bool(true)));
    });
  });

  describe('Token Operations', () => {
    beforeEach(async () => {
      // Create test accounts
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.alice), Cl.uint(1000)],
        accounts.deployer
      );
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.bob), Cl.uint(500)],
        accounts.deployer
      );
    });

    it('should mint tokens to account', async () => {
      const mintResult = await clarinet.callPublicFn(
        contractName,
        'mint-tokens',
        [Cl.principal(accounts.alice), Cl.uint(500)],
        accounts.deployer
      );
      
      expect(mintResult.result).toEqual(Cl.ok(Cl.bool(true)));
      
      const newBalance = await clarinet.callReadOnlyFn(
        contractName,
        'get-balance',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      
      expect(newBalance.result).toEqual(Cl.uint(1500));
    });

    it('should burn tokens from account', async () => {
      const burnResult = await clarinet.callPublicFn(
        contractName,
        'burn-tokens',
        [Cl.principal(accounts.alice), Cl.uint(200)],
        accounts.deployer
      );
      
      expect(burnResult.result).toEqual(Cl.ok(Cl.bool(true)));
      
      const newBalance = await clarinet.callReadOnlyFn(
        contractName,
        'get-balance',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      
      expect(newBalance.result).toEqual(Cl.uint(800));
    });

    it('should fail to burn more than available balance', async () => {
      const burnResult = await clarinet.callPublicFn(
        contractName,
        'burn-tokens',
        [Cl.principal(accounts.alice), Cl.uint(2000)],
        accounts.deployer
      );
      
      expect(burnResult.result).toEqual(Cl.err(Cl.uint(101))); // ERR_INSUFFICIENT_BALANCE
    });
  });

  describe('Transfers', () => {
    beforeEach(async () => {
      // Setup test accounts
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.alice), Cl.uint(1000)],
        accounts.deployer
      );
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.bob), Cl.uint(500)],
        accounts.deployer
      );
    });

    it('should transfer tokens between accounts', async () => {
      const transferResult = await clarinet.callPublicFn(
        contractName,
        'transfer',
        [Cl.principal(accounts.bob), Cl.uint(300), Cl.stringAscii('Test payment')],
        accounts.alice
      );
      
      expect(transferResult.result).toEqual(Cl.ok(Cl.uint(1))); // Transaction ID
      
      // Check balances
      const aliceBalance = await clarinet.callReadOnlyFn(
        contractName,
        'get-balance',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      expect(aliceBalance.result).toEqual(Cl.uint(700));
      
      const bobBalance = await clarinet.callReadOnlyFn(
        contractName,
        'get-balance',
        [Cl.principal(accounts.bob)],
        accounts.bob
      );
      expect(bobBalance.result).toEqual(Cl.uint(800));
    });

    it('should fail transfer with insufficient balance', async () => {
      const transferResult = await clarinet.callPublicFn(
        contractName,
        'transfer',
        [Cl.principal(accounts.bob), Cl.uint(1500), Cl.stringAscii('Too much')],
        accounts.alice
      );
      
      expect(transferResult.result).toEqual(Cl.err(Cl.uint(101))); // ERR_INSUFFICIENT_BALANCE
    });

    it('should transfer with nonce for replay protection', async () => {
      const transferResult = await clarinet.callPublicFn(
        contractName,
        'transfer-with-nonce',
        [
          Cl.principal(accounts.bob),
          Cl.uint(200),
          Cl.uint(1),
          Cl.stringAscii('Nonce transfer')
        ],
        accounts.alice
      );
      
      expect(transferResult.result).toEqual(Cl.ok(Cl.uint(1)));
      
      // Check nonce was updated
      const aliceNonce = await clarinet.callReadOnlyFn(
        contractName,
        'get-nonce',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      expect(aliceNonce.result).toEqual(Cl.uint(1));
    });

    it('should fail with invalid nonce', async () => {
      const transferResult = await clarinet.callPublicFn(
        contractName,
        'transfer-with-nonce',
        [
          Cl.principal(accounts.bob),
          Cl.uint(200),
          Cl.uint(5), // Wrong nonce
          Cl.stringAscii('Bad nonce')
        ],
        accounts.alice
      );
      
      expect(transferResult.result).toEqual(Cl.err(Cl.uint(106))); // ERR_INVALID_NONCE
    });
  });

  describe('Admin Functions', () => {
    it('should add new admin', async () => {
      const addAdminResult = await clarinet.callPublicFn(
        contractName,
        'add-admin',
        [Cl.principal(accounts.admin)],
        accounts.deployer
      );
      
      expect(addAdminResult.result).toEqual(Cl.ok(Cl.bool(true)));
      
      const isAdmin = await clarinet.callReadOnlyFn(
        contractName,
        'is-admin',
        [Cl.principal(accounts.admin)],
        accounts.admin
      );
      
      expect(isAdmin.result).toEqual(Cl.bool(true));
    });

    it('should pause contract', async () => {
      const pauseResult = await clarinet.callPublicFn(
        contractName,
        'toggle-contract-status',
        [],
        accounts.deployer
      );
      
      expect(pauseResult.result).toEqual(Cl.ok(Cl.bool(false))); // Contract now inactive
      
      const contractInfo = await clarinet.callReadOnlyFn(
        contractName,
        'get-contract-info',
        [],
        accounts.deployer
      );
      
      expect(contractInfo.result.active).toEqual(Cl.bool(false));
    });
  });

  describe('Read-Only Functions', () => {
    it('should get account info', async () => {
      await clarinet.callPublicFn(
        contractName,
        'create-account',
        [Cl.principal(accounts.alice), Cl.uint(750)],
        accounts.deployer
      );
      
      const accountInfo = await clarinet.callReadOnlyFn(
        contractName,
        'get-account-info',
        [Cl.principal(accounts.alice)],
        accounts.alice
      );
      
      expect(accountInfo.result).toEqual(
        Cl.tuple({
          'balance': Cl.uint(750),
          'nonce': Cl.uint(0),
          'active': Cl.bool(true),
          'is-admin': Cl.bool(false)
        })
      );
    });
  });
});